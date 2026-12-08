import { loadEnv } from "../src/config/loadEnv";
import { EmailTemplateService } from "../src/services/emailTemplateService";
import { resolveEmailAssetBase, usesHostedEmailAssets, EMAIL_DECORATIVE_IMAGE_KEYS } from "../src/services/emailAssetBase";

async function main() {
  loadEnv();
  console.log("useHostedAssets:", usesHostedEmailAssets());
  console.log("EMAIL_DECORATIVE_IMAGE_KEYS:", EMAIL_DECORATIVE_IMAGE_KEYS);
}
main().catch(console.error);
