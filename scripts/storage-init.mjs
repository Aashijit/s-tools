// Creates the storage bucket if it doesn't exist. Usage: npm run storage:init
import { CreateBucketCommand, HeadBucketCommand, S3Client } from "@aws-sdk/client-s3";

const Bucket = process.env.S3_BUCKET ?? "sunflower-documents";
const s3 = new S3Client({
  endpoint: process.env.S3_ENDPOINT || undefined,
  region: process.env.S3_REGION || "us-east-1",
  forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true",
  credentials: {
    accessKeyId: process.env.S3_ACCESS_KEY_ID ?? "",
    secretAccessKey: process.env.S3_SECRET_ACCESS_KEY ?? "",
  },
});

for (let attempt = 1; ; attempt++) {
  try {
    try {
      await s3.send(new HeadBucketCommand({ Bucket }));
      console.log(`Bucket "${Bucket}" is ready.`);
    } catch (e) {
      if (e?.$metadata?.httpStatusCode !== 404) throw e;
      await s3.send(new CreateBucketCommand({ Bucket }));
      console.log(`Created bucket "${Bucket}".`);
    }
    break;
  } catch (e) {
    if (attempt >= 20) throw e;
    await new Promise((r) => setTimeout(r, 1500)); // storage may still be starting
  }
}
