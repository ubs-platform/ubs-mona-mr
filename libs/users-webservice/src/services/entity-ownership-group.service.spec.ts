/// <reference types="jest" />
import { Capability } from '@ubs-platform/users-common';
import { UniqueConstraintError } from '@ubs-platform/users-repository';
import { EntityOwnershipGroupService } from './entity-ownership-group.service';

describe('EntityOwnershipGroupService', () => {
    let service: EntityOwnershipGroupService;
    let eogRepository: any;
    let invitationRepository: any;
    let mapper: any;
    let userServiceLocal: any;
    let emailService: any;
    let eoRepository: any;

    beforeEach(() => {
        eogRepository = {
            findById: jest.fn(),
            findByCreationKey: jest.fn(),
            save: jest.fn(),
            saveMembersIfUnchanged: jest.fn(),
        };
        invitationRepository = {};
        mapper = {
            toDto: jest.fn(),
            toEntityCreate: jest.fn(),
        };
        userServiceLocal = {
            findById: jest.fn(),
            findUserByLogin: jest.fn(),
        };
        emailService = {};
        eoRepository = {};

        service = new EntityOwnershipGroupService(
            eogRepository,
            invitationRepository,
            mapper,
            userServiceLocal,
            emailService,
            eoRepository,
        );
    });

    const groupInput = {
        name: 'Platform', description: 'Admin team', creationKey: 'stable-key',
        initialUserEntityCapabilities: [],
    };

    it('adds an invited service account directly, without invitation or mail', async () => {
        const group = { _id: 'g1', name: 'Platform', userCapabilities: [] as any[] };
        eogRepository.findById.mockResolvedValue(group);
        userServiceLocal.findUserByLogin.mockResolvedValue({ id: 'svc1', kind: 'SERVICE', name: 'Bot' });
        userServiceLocal.findById.mockResolvedValue({ name: 'Bot', surname: '' });
        eoRepository.removeUserFromGroupOwnerships = jest.fn();

        await service.addUserCapabilityInvite(
            'g1',
            { userLogin: 'svc-bot', entityCapabilities: [], capabilities: [Capability.VIEW] },
            { id: 'owner', roles: [] } as any,
        );

        expect(group.userCapabilities).toEqual([
            expect.objectContaining({ userId: 'svc1', groupCapabilities: [Capability.VIEW] }),
        ]);
        expect(eogRepository.save).toHaveBeenCalledWith(group);
    });

    it('reuses a group after a lost response and rejects changed retry input', async () => {
        let stored: object | null = null;
        eogRepository.findByCreationKey.mockImplementation(async () => stored);
        const entity = {};
        eogRepository.save.mockImplementation(async (e: object) => { stored = e; return e; });
        mapper.toEntityCreate.mockReturnValue(entity);
        mapper.toDto.mockImplementation((group: object) => group);
        const first = await service.createGroup(groupInput, 'admin');
        expect(await service.createGroup(groupInput, 'admin')).toBe(first);
        expect(eogRepository.save).toHaveBeenCalledTimes(1);
        await expect(service.createGroup({ ...groupInput, name: 'Changed' }, 'admin')).rejects.toThrow('different input');
    });

    it('resolves a concurrent duplicate-key insert to the same group', async () => {
        const saved = {};
        mapper.toEntityCreate.mockReturnValue(saved);
        eogRepository.findByCreationKey.mockResolvedValueOnce(null);
        eogRepository.save.mockRejectedValueOnce(new UniqueConstraintError());
        eogRepository.findByCreationKey.mockResolvedValue(saved);
        mapper.toDto.mockReturnValue({ id: 'same-group' });
        expect(await service.createGroup(groupInput, 'admin')).toEqual({ id: 'same-group' });
    });

    it('scopes creation keys to users and surfaces real persistence failures', async () => {
        mapper.toEntityCreate.mockReturnValue({});
        eogRepository.findByCreationKey.mockResolvedValue(null);
        await service.createGroup(groupInput, 'admin-a');
        await service.createGroup(groupInput, 'admin-b');
        expect(eogRepository.findByCreationKey.mock.calls[0][0]).not.toEqual(eogRepository.findByCreationKey.mock.calls[1][0]);
        eogRepository.save.mockRejectedValue(new Error('database offline'));
        await expect(service.createGroup(groupInput, 'admin-a')).rejects.toThrow('database offline');
    });

    it.each(['', ' ', 'x'.repeat(201), 42])('rejects invalid retry keys', async key => {
        await expect(service.createGroup({ ...groupInput, creationKey: key as string }, 'admin')).rejects.toThrow('Invalid group creation key');
    });

    it('allows a group owner to edit their own capabilities', async () => {
        const group = {
            _id: 'group-1',
            __v: 0,
            userCapabilities: [
                {
                    userId: 'owner-user',
                    groupCapabilities: [Capability.OWNER],
                    entityCapabilities: [],
                },
            ],
        };

        eogRepository.findById.mockResolvedValue(group);
        eogRepository.saveMembersIfUnchanged.mockResolvedValue(true);
        mapper.toDto.mockReturnValue({ id: 'group-1' });

        await expect(
            service.updateUserCapability(
                'group-1',
                {
                    userId: 'owner-user',
                    groupCapabilities: [Capability.OWNER],
                    entityCapabilities: [],
                },
                { id: 'owner-user', roles: [] } as any,
            ),
        ).resolves.toBeDefined();

        expect(eogRepository.saveMembersIfUnchanged).toHaveBeenCalledWith(group);
    });

    it('allows a group owner to remove another member', async () => {
        const group = {
            _id: 'group-1',
            __v: 0,
            userCapabilities: [
                {
                    userId: 'owner-user',
                    groupCapabilities: [Capability.OWNER],
                    entityCapabilities: [],
                },
                {
                    userId: 'member-user',
                    groupCapabilities: [],
                    entityCapabilities: [],
                },
            ],
        };

        eogRepository.findById.mockResolvedValue(group);
        eogRepository.saveMembersIfUnchanged.mockResolvedValue(true);

        await expect(
            service.removeUserCapability(
                'group-1',
                'member-user',
                { id: 'owner-user', roles: [] } as any,
            ),
        ).resolves.toBeUndefined();

        expect(eogRepository.saveMembersIfUnchanged).toHaveBeenCalled();
        expect(group.userCapabilities.map((u) => u.userId)).toEqual(['owner-user']);
    });

    it('reports a concurrent member change as a conflict', async () => {
        eogRepository.findById.mockResolvedValue({
            _id: 'group-1',
            userCapabilities: [
                { userId: 'owner-user', groupCapabilities: [Capability.OWNER], entityCapabilities: [] },
                { userId: 'member-user', groupCapabilities: [], entityCapabilities: [] },
            ],
        });
        eogRepository.saveMembersIfUnchanged.mockResolvedValue(false);
        await expect(
            service.removeUserCapability('group-1', 'member-user', { id: 'owner-user', roles: [] } as any),
        ).rejects.toThrow('modified concurrently');
    });
});
