/**
 * The Mac installer's window, in points: its size, title bar included, and the center of each icon. The background
 * (scripts/build-dmg-background.mjs) draws a card under each. Someone's Finder may show its path bar, which covers the last 60.
 */
export const DMG = { width: 640, height: 440, iconSize: 104, app: { x: 176, y: 178 }, applications: { x: 464, y: 178 } };
