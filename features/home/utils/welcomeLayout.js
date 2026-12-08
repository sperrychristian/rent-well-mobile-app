// milestone 3 device fixes: the Welcome screen's logo was a 34 point icon next to the name, small and
// lost on a big phone. these work out the hero sizes from the window so the logo leads the screen
import { fitFontSize } from '../../../util/fitFontSize';
import { SIZES, SPACING } from '../../../constants/theme';

// the logo is about 31 percent of the short side of the window, never smaller than a thumb or taller
// than a third of a landscape phone
export const logo_share = 0.31;
export const logo_min = 88;
export const logo_max = 168;
// the name's size steps, biggest first, the same Fraunces as the wordmark everywhere else
export const name_steps = [56, 52, 48, 44, 40, 36, 32, 28];
// the name can grow with the system text size, up to this much
export const name_max_multiplier = 1.3;

// true when the hero and the buttons should sit side by side (a wide landscape window)
export function isSideBySide(width, height) {
  return width > height && width >= 700;
}

// how much room the hero column has across, after the screen padding, the notch, and the other column
export function heroWidth(width, height, insets) {
  const sides = (insets ? insets.left + insets.right : 0) + SIZES.screen_padding * 2;
  // the screen caps the content's width first and pads inside that cap, so I do it in the same order
  const cap = isSideBySide(width, height) ? SIZES.content_max_width * 2 : SIZES.content_max_width;
  const content = Math.min(width, cap) - sides;
  return isSideBySide(width, height) ? (content - SPACING.xl) / 2 : content;
}

// the logo size, the name's font size and line height, and the gap between them, for this window
export function welcomeHeroSizes(width, height, insets, font_scale) {
  const short_side = Math.min(width, height);
  const logo = Math.round(Math.min(logo_max, Math.max(logo_min, short_side * logo_share)));
  const scale = Math.min(font_scale > 0 ? font_scale : 1, name_max_multiplier);
  const name = fitFontSize('Rent Well', heroWidth(width, height, insets), name_steps, scale);
  return {
    logo: logo,
    name: name,
    name_line: Math.round(name * 1.2),
    gap: logo >= 120 ? SPACING.md : SPACING.sm,
  };
}
