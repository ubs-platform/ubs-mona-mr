import { Controller } from '@nestjs/common';
import {
  BaseCrudController,
  CrudControllerConfig,
} from '@ubs-platform/crud-base';
import {
  GreenhatProjectDTO,
  GreenhatProjectSearchDTO,
} from '@ubs-platform/greenhat-common';
import type { IDocProjectModel } from '@ubs-platform/greenhat-repository';
import { ProjectService } from '../service/project.service';

@Controller('greenhat/project')
@CrudControllerConfig({
  authorization: {
    ALL: { needsAuthenticated: true },
  },
})
export class ProjectController extends BaseCrudController<
  IDocProjectModel,
  string,
  GreenhatProjectDTO,
  GreenhatProjectDTO,
  GreenhatProjectSearchDTO
> {
  constructor(private readonly projectService: ProjectService) {
    super(projectService);
  }
}
