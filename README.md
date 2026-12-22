# Dayframe — Photo Calendar

A personal photo calendar for collecting everyday memories and making plans for the days ahead. Dayframe brings a simple desk-calendar feel to your browser, with space for photos, notes, and the little moments you want to remember.

## Features

- Browse a monthly calendar and add up to five photos to each past or current day.
- Select a photo to view it larger, and remove individual photos with confirmation.
- Write and save a short plan for a future date. Your plan stays visible when the day arrives.
- Spot days with extra photos or saved plans at a glance.
- Use the calendar on desktop or mobile, with subtle animations that respect reduced-motion preferences.
- Automatically resize and compress uploaded photos before saving them.

## Getting started

You'll need Node.js **20.19 or later in the 20.x release line**, or **22.12 or later**, and npm.

1. Clone the repository and enter the project folder:

   ```bash
   git clone https://github.com/aayush-gurung88/photo-calendar.git
   cd photo-calendar
   ```

2. Install the dependencies:

   ```bash
   npm ci
   ```

3. Start the development server:

   ```bash
   npm run dev
   ```

4. Open the local URL printed in the terminal.

## Available commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the local development server. |
| `npm run build` | Checks TypeScript and builds the app for production. |
| `npm run preview` | Previews the production build locally. |
| `npm run lint` | Checks the code with ESLint. |

## Your photos and plans

Dayframe saves photos and plans in your browser using IndexedDB. They stay on the browser and device where you added them; the app does not currently sync data across devices or provide a backup. Clearing the browser's site data can delete them. Different addresses, such as `localhost` and a deployed website, also have separate storage.

New photos are resized to a maximum of 1600 pixels on their longest side without upscaling, then compressed as WebP when supported, with a JPEG fallback. Compression may reduce image quality. Keep the original files if you want full-resolution copies.

## Built with

- React and TypeScript
- Vite
- Motion for React
- date-fns
- Tailwind CSS
