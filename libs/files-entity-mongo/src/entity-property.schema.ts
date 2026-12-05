import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { IEntityPropertyModel } from '@ubs-platform/files-repository';

@Schema()
export class EntityProperty implements IEntityPropertyModel {
  _id?: any;

  @Prop(String)
  category: string;

  @Prop(String)
  serviceTcpHost: string;

  @Prop(String)
  serviceTcpPort: string;
}

export type EntityPropertyDoc = EntityProperty & Document;
export const EntityPropertySchema =
  SchemaFactory.createForClass(EntityProperty);
