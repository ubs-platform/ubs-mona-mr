import { createHmac, timingSafeEqual } from 'node:crypto';
import { JwtConstants } from '@ubs-platform/users-consts';

/**
 * Short-lived, signed permission to listen to one chat session.
 *
 * `EventSource` cannot send an Authorization header, so the client first
 * obtains a ticket with its JWT and passes it as a query parameter. The
 * ticket is stateless (HMAC), so any instance can verify it.
 */
export const LISTEN_TICKET_TTL_MS = 10 * 60 * 1000;

function signingKey(): Buffer {
    const secret = JwtConstants.SECRET_JWT;
    if (!secret) throw new Error('NX_SECRET_JWT is not set');
    // A key derived for this purpose only, so tickets can never be used as JWT signatures.
    return createHmac('sha256', secret).update('superlama-listen-ticket').digest();
}

function sign(payload: string): string {
    return createHmac('sha256', signingKey()).update(payload).digest('base64url');
}

export function createListenTicket(sessionId: string, userId: string, now = Date.now()): string {
    const payload = Buffer.from(
        JSON.stringify({ s: sessionId, u: userId, e: now + LISTEN_TICKET_TTL_MS }),
    ).toString('base64url');
    return `${payload}.${sign(payload)}`;
}

/** The user id of a valid, unexpired ticket for this session; otherwise null. */
export function verifyListenTicket(
    ticket: string | undefined,
    sessionId: string,
    now = Date.now(),
): string | null {
    if (typeof ticket !== 'string') return null;
    const [payload, signature, extra] = ticket.split('.');
    if (!payload || !signature || extra !== undefined) return null;
    const expected = Buffer.from(sign(payload));
    const given = Buffer.from(signature);
    if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
    try {
        const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
        if (data.s !== sessionId || typeof data.u !== 'string' || !(data.e > now)) return null;
        return data.u;
    } catch {
        return null;
    }
}
