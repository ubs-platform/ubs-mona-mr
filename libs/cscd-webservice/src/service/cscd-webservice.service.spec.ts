import { Test, TestingModule } from '@nestjs/testing';
import { CSCD_REPOSITORY } from '@ubs-platform/cscd-repository';
import { CscdWebserviceService } from './cscd-webservice.service';

describe('CscdWebserviceService', () => {
  let service: CscdWebserviceService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CscdWebserviceService,
        { provide: CSCD_REPOSITORY, useValue: {} },
      ],
    }).compile();

    service = module.get<CscdWebserviceService>(CscdWebserviceService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
