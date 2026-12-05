import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { IGlobalVariableModel } from '@ubs-platform/notify-repository';

@Schema()
export class GlobalVariable implements IGlobalVariableModel {
  _id: string;

  @Prop()
  name: string;

  //   @Prop()
  //   language: String;

  @Prop(Array<{ language: string; value: string }>)
  values: Array<{ language: string; value: string }> = [];
}

export const GlobalVariableSchema =
  SchemaFactory.createForClass(GlobalVariable);
