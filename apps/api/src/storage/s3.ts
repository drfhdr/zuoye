import {
  GetObjectCommand,
  PutObjectCommand,
  S3Client
} from "@aws-sdk/client-s3";

import type { ApiConfig } from "../config.js";

export type ObjectBody = {
  bytes: Buffer;
  contentType: string;
};

export const createObjectStorage = (config: ApiConfig) => {
  const client = new S3Client({
    endpoint: config.objectStorageEndpoint,
    forcePathStyle: true,
    region: config.objectStorageRegion,
    credentials: {
      accessKeyId: config.objectStorageAccessKeyId,
      secretAccessKey: config.objectStorageSecretAccessKey
    }
  });

  return {
    putObject: async (key: string, body: Buffer, contentType: string) => {
      await client.send(
        new PutObjectCommand({
          Bucket: config.objectStorageBucket,
          Key: key,
          Body: body,
          ContentType: contentType
        })
      );
    },
    getObject: async (key: string): Promise<ObjectBody> => {
      const result = await client.send(
        new GetObjectCommand({
          Bucket: config.objectStorageBucket,
          Key: key
        })
      );

      if (!result.Body) {
        throw new Error(`Object body missing for key: ${key}`);
      }

      const bytes = Buffer.from(await result.Body.transformToByteArray());
      return {
        bytes,
        contentType: result.ContentType ?? "application/octet-stream"
      };
    }
  };
};
