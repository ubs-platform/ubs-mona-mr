import { Inject, Injectable, OnModuleInit } from '@nestjs/common';
import { ClientProxy, ClientKafka, ClientRMQ } from '@nestjs/microservices';
import { MICROSERVICE_CLIENT } from '@ubs-platform/microservice-setup-util';
import { UserAuthBackendDTO, UserDTO } from '@ubs-platform/users-common';
import { firstValueFrom } from 'rxjs';

@Injectable()
export class UserService implements OnModuleInit {
    constructor(
        @Inject(MICROSERVICE_CLIENT) 
        private kafkaClient: ClientProxy | ClientKafka | ClientRMQ,
    ) {}
    onModuleInit() {
        (this.kafkaClient as ClientKafka).subscribeToResponseOf?.('user-by-id');
        (this.kafkaClient as ClientKafka).subscribeToResponseOf?.('user-by-login');
        (this.kafkaClient as ClientKafka).subscribeToResponseOf?.('user-by-api-key-hash');
    }

    async findUserAuth(userId: any): Promise<UserDTO> {
        
        // console.debug('Fetching user');
        const user = (await firstValueFrom(
            this.kafkaClient.send('user-by-id', userId),
        )) as UserDTO;
        // console.debug(`The request made by: ${user.name} ${user.surname}`);
        return user;
    }

    /** The service account an API key acts as; null when the key is rejected. */
    async findUserByApiKeyHash(
        keyHash: string,
    ): Promise<UserAuthBackendDTO | null> {
        const { user } = (await firstValueFrom(
            this.kafkaClient.send('user-by-api-key-hash', keyHash),
        )) as { user: UserAuthBackendDTO | null };
        return user;
    }

    async findUserByLogin(login: string): Promise<UserDTO> {
        const user = (await firstValueFrom(
            this.kafkaClient.send('user-by-login', login),
        )) as UserDTO;
        return user;
    }
}
