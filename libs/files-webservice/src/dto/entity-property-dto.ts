export class EntityPropertyDto {
  category: string;
  serviceTcpHost: string;
  serviceTcpPort: string;
  // entityGroup: String;
  // entityName: String;
  // maxFileSizeBytes: Number;
  // acceptedType: String[];
  // volatileAtInitialized: Boolean;
}

export interface EntityPropertySearchDto {
  category: string;
}
