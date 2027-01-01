import { Test, TestingModule } from '@nestjs/testing';
import { DevMonolithController } from './dev-monolith.controller';

describe('DevMonolithController', () => {
  it('should be defined', async () => {
    const app: TestingModule = await Test.createTestingModule({
      controllers: [DevMonolithController],
      providers: [{ provide: 'MICROSERVICE_CLIENT', useValue: {} }],
    }).compile();

    expect(app.get(DevMonolithController)).toBeDefined();
  });
});
