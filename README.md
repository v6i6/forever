# Code-Art Lily Bouquet ("D" & "A")

A static, single-page interactive HTML5 Canvas web experience featuring an animated code-art lily bouquet flanked by glowing code-art letters **D** (left) and **A** (right) on a pure `#000000` background.

## Project Structure

- `index.html` — Page markup, canvas stage, and `<audio>` element
- `style.css` — Full-viewport black stage and floating glassmorphism music control
- `script.js` — Procedural code-symbol bouquet, lily blooms, D/A letter sampling, and music controller
- `song.mp3` — Local background audio file (replace with your own MP3 track)

## Adding Your Music

Place your desired audio track in this root folder named **`song.mp3`**.
Because browsers restrict autoplay with sound until user interaction, music starts smoothly on the user's first click or tap anywhere on the page (or directly on the Play/Pause button).

## Deployment

Drag and drop this entire folder onto **Netlify Drop**, **Vercel**, or push to **GitHub Pages**. No build step or dependencies required.
