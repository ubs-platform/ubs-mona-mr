import { BadRequestException } from '@nestjs/common';
import * as dns from 'node:dns';
import * as http from 'node:http';
import * as https from 'node:https';
import { BlockList, isIP, LookupFunction } from 'node:net';

/**
 * Addresses an external URL must never reach: loopback, private, link-local
 * (cloud metadata), carrier-grade NAT, multicast, reserved and documentation
 * ranges. IPv4-mapped IPv6 addresses are checked against the IPv4 rules.
 */
const BLOCKED = new BlockList();
for (const [net, prefix] of [
    ['0.0.0.0', 8],
    ['10.0.0.0', 8],
    ['100.64.0.0', 10],
    ['127.0.0.0', 8],
    ['169.254.0.0', 16],
    ['172.16.0.0', 12],
    ['192.0.0.0', 24],
    ['192.0.2.0', 24],
    ['192.168.0.0', 16],
    ['198.18.0.0', 15],
    ['198.51.100.0', 24],
    ['203.0.113.0', 24],
    ['224.0.0.0', 4],
    ['240.0.0.0', 4],
] as const) {
    BLOCKED.addSubnet(net, prefix, 'ipv4');
}
for (const [net, prefix] of [
    ['::', 128],
    ['::1', 128],
    ['64:ff9b::', 96],
    ['100::', 64],
    ['2001:db8::', 32],
    ['fc00::', 7],
    ['fe80::', 10],
    ['ff00::', 8],
] as const) {
    BLOCKED.addSubnet(net, prefix, 'ipv6');
}

export function isPublicAddress(address: string): boolean {
    const family = isIP(address);
    if (family === 0) return false;
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address);
    if (mapped) return !BLOCKED.check(mapped[1], 'ipv4');
    return !BLOCKED.check(address, family === 4 ? 'ipv4' : 'ipv6');
}

export interface SafeFetchOptions {
    timeoutMs: number;
    maxRedirects: number;
    /** Download limit for a response with this MIME type. */
    maxBytes: (mimeType: string) => number;
    /** Tests only: which resolved addresses may be contacted. */
    isAllowedAddress?: (address: string) => boolean;
}

export interface FetchedImage {
    buffer: Buffer;
    mimeType: string;
}

/**
 * Downloads an image from a public http(s) URL.
 *
 * Every connection, including each redirect, is checked against the
 * resolved IP address, so host names pointing to internal addresses and
 * DNS rebinding are refused, not just literal private IPs. The body is
 * streamed and aborted as soon as it exceeds the limit.
 */
export async function safeFetchImage(
    url: string,
    options: SafeFetchOptions,
): Promise<FetchedImage> {
    const allowed = options.isAllowedAddress ?? isPublicAddress;
    const deadline = Date.now() + options.timeoutMs;
    let current = parseUrl(url);
    for (let redirects = 0; ; redirects++) {
        const result = await requestOnce(current, options, allowed, deadline);
        if ('redirect' in result) {
            if (redirects >= options.maxRedirects) {
                throw new BadRequestException('proxy-fetch-failed');
            }
            current = parseUrl(new URL(result.redirect, current).toString());
            continue;
        }
        return result;
    }
}

function parseUrl(url: string): URL {
    let parsed: URL;
    try {
        parsed = new URL(url);
    } catch {
        throw new BadRequestException('invalid-proxy-url');
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        throw new BadRequestException('invalid-proxy-url');
    }
    if (parsed.username || parsed.password) {
        throw new BadRequestException('invalid-proxy-url');
    }
    return parsed;
}

function guardedLookup(allowed: (address: string) => boolean): LookupFunction {
    return (hostname, options, callback) => {
        dns.lookup(hostname, { ...options, all: true }, (error, addresses) => {
            if (error) return callback(error, '', 0);
            const list = addresses as dns.LookupAddress[];
            // Refuse when any address is internal, so a mixed answer cannot be used.
            if (!list.length || list.some((a) => !allowed(a.address))) {
                const refused = Object.assign(new Error('proxy-address-refused'), {
                    code: 'EPROXYREFUSED',
                });
                return callback(refused, '', 0);
            }
            if ((options as dns.LookupOptions).all) {
                return (callback as any)(null, list);
            }
            callback(null, list[0].address, list[0].family);
        });
    };
}

function requestOnce(
    url: URL,
    options: SafeFetchOptions,
    allowed: (address: string) => boolean,
    deadline: number,
): Promise<FetchedImage | { redirect: string }> {
    // Literal IPs are not resolved, so the lookup guard would not see them.
    const host = url.hostname.replace(/^\[|\]$/g, '');
    if (isIP(host) && !allowed(host)) {
        return Promise.reject(new BadRequestException('invalid-proxy-url'));
    }
    const remaining = deadline - Date.now();
    if (remaining <= 0) {
        return Promise.reject(new BadRequestException('proxy-fetch-failed'));
    }

    return new Promise((resolveOuter, rejectOuter) => {
        const client = url.protocol === 'https:' ? https : http;
        // Bounds the whole request; the socket timeout below only covers inactivity.
        const timer = setTimeout(() => fail(new BadRequestException('proxy-fetch-failed')), remaining);
        const resolve = (value: FetchedImage | { redirect: string }) => {
            clearTimeout(timer);
            resolveOuter(value);
        };
        const fail = (error: unknown) => {
            clearTimeout(timer);
            req.destroy();
            rejectOuter(error instanceof BadRequestException ? error : new BadRequestException('proxy-fetch-failed'));
        };
        const req = client.get(
            url,
            {
                lookup: guardedLookup(allowed),
                timeout: remaining,
                headers: { accept: 'image/*' },
            },
            (res) => {
                const status = res.statusCode ?? 0;
                if (status >= 300 && status < 400 && res.headers.location) {
                    res.resume();
                    resolve({ redirect: res.headers.location });
                    return;
                }
                if (status < 200 || status >= 300) {
                    res.resume();
                    return fail(new BadRequestException('proxy-fetch-failed'));
                }
                const mimeType = (res.headers['content-type'] ?? '')
                    .split(';')[0]
                    .trim()
                    .toLowerCase();
                if (!mimeType.startsWith('image/')) {
                    res.resume();
                    return fail(new BadRequestException('not-an-image'));
                }
                const limit = options.maxBytes(mimeType);
                const declared = Number(res.headers['content-length']);
                if (Number.isFinite(declared) && declared > limit) {
                    return fail(new BadRequestException('image-too-large'));
                }
                const chunks: Buffer[] = [];
                let size = 0;
                res.on('data', (chunk: Buffer) => {
                    size += chunk.length;
                    if (size > limit) {
                        return fail(new BadRequestException('image-too-large'));
                    }
                    chunks.push(chunk);
                });
                res.on('end', () => resolve({ buffer: Buffer.concat(chunks), mimeType }));
                res.on('error', fail);
            },
        );
        req.on('timeout', () => fail(new BadRequestException('proxy-fetch-failed')));
        req.on('error', fail);
    });
}
