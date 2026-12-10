/* An itch.io player is cross-origin. Reading its parent document or screen
   dimensions is unnecessary: media queries inside this document use its frame. */
if (window.self !== window.top) {
  document.documentElement.classList.add("embedded-game");
}
