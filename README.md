# LoL Champions Checklist

A **League of Legends Arena mode** checklist web app.
Pulls champion icons live from Riot's Data Dragon API and lets you track your progress for e.g. an A–Z Arena challenge.

## Features
- **Live champion list** from Riot's Data Dragon (no API key).
- Click a champion to toggle **Won** — progress bar and counters update as you go.
- **Filters**: search (just start typing), All / Not won / Won, role, and first letter. A letter turns green once every champion under it is won.
- **Random**: picks a champion you haven't won with from the ones currently shown.
- **Next**: jumps to the first unwon champion alphabetically.
- **Build** link on each card (Arena build on METAsrc).
- Undo / redo (`Ctrl+Z`, `Ctrl+Y`), bulk mark / clear for the shown champions.
- Five themes, light and dark.
- Progress saved in your browser (localStorage); export / import as JSON.

## Live Demo
[**Open on GitHub Pages →**](https://Luner-0.github.io/lol-champions-checklist/)

## Development
Static HTML/CSS/JS, no build step and no backend.

```bash
git clone https://github.com/Luner-0/lol-champions-checklist.git
cd lol-champions-checklist
npx http-server
```
