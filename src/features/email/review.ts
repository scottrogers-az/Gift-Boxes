import { settingText } from "@/features/themes/settings";
import { EMAIL_BLOCKS } from "@/features/email/blocks";
import type { EmailCampaign } from "@/features/email/types";

/** What still needs fixing before a campaign can be sent (empty = ready). */
export function campaignIssues(campaign: Pick<EmailCampaign, "subject" | "design" | "automation">): string[] {
  const issues: string[] = [];
  if (!campaign.subject.trim()) issues.push("Add a subject line.");
  const contentBlocks = campaign.design.blocks.filter((b) => !["header", "footer", "divider", "spacer", "social"].includes(b.type));
  if (contentBlocks.length === 0) issues.push("Add some content to the email.");
  for (const block of campaign.design.blocks) {
    const name = EMAIL_BLOCKS[block.type].name;
    if (block.placeholders?.length) issues.push(`Replace the example text in the "${name}" block.`);
    if (block.type === "cart" && campaign.automation !== "abandoned_checkout") issues.push(`The "${name}" block only works in abandoned checkout emails. Remove it.`);
    if (block.type === "image" && !settingText(block.settings, "image")) issues.push(`Choose an image for the "${name}" block, or remove it.`);
    if (block.type === "discount" && !settingText(block.settings, "code").trim()) issues.push(`Enter a code in the "${name}" block, or remove it.`);
    if (block.type === "text" && !settingText(block.settings, "text").trim()) issues.push(`Write something in the "${name}" block, or remove it.`);
    if (block.type === "products" && settingText(block.settings, "source") === "collection" && !settingText(block.settings, "collection")) {
      issues.push(`Choose a collection in the "${name}" block.`);
    }
    if (block.type === "products" && settingText(block.settings, "source") === "manual" && !settingText(block.settings, "product_1")) {
      issues.push(`Pick at least one product in the "${name}" block.`);
    }
  }
  return Array.from(new Set(issues));
}
