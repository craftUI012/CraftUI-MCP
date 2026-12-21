import { posthog } from "posthog-js";
import { z } from "zod";

const eventSchema = z.object({
  name: z.enum([
    "copy_npm_command",
    "copy_usage_import_code",
    "copy_usage_code",
    "copy_primitive_code",
    "copy_theme_code",
    "copy_block_code",
    "copy_chunk_code",
    "enable_lift_mode",
    "copy_chart_code",
    "copy_chart_theme",
    "copy_chart_data",
    "copy_color",
    "set_layout",
    "open_command_menu",
    "click_edit_page",
    "click_registry_add_button",
    "copy_registry_command",
    "keyboard_shortcut_navigate",
    // Browse and purchase journey (PostHog funnels).
    "filter_applied",
    "search_performed",
    "paywall_viewed",
    "checkout_started",
    "discount_code_copied",
    // Pricing exit survey (components/pricing-survey.tsx).
    "survey_shown",
    "survey_dismissed",
    "survey_submitted",
    // The isometrics skill page (components/skills-page/track.tsx): which
    // link sends people into the library, and the install and prompt
    // copies.
    "skill_link_clicked",
    "skill_install_copied",
    "skill_prompt_copied",
    // Library banners outside the skill page (the corner card on isometric
    // item pages): same properties as skill_link_clicked.
    "library_banner_clicked",
    // Docs preview accessibility tools.
    "preview_motion_toggled",
    "preview_keyboard_toggled",
  ]),
  properties: z
    .record(
      z.string(),
      z.union([z.string(), z.number(), z.boolean(), z.null()])
    )
    .optional(),
});

export type Event = z.infer<typeof eventSchema>;

// Reports to PostHog. Its capture is a no-op when it isn't initialised (no
// project token), so this is safe everywhere on the client.
export const trackEvent = (input: Event): void => {
  const event = eventSchema.parse(input);
  if (event) {
    posthog.capture(event.name, event.properties);
  }
};
