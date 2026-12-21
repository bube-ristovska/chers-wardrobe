# Closet-Tron 2000

I vibe coded this app for picking outfits from the clothes I already own. The design is inspired by the iconic 90's movie *Clueless*: a chunky retro computer screen, an animal-print background, a pixel font and big 3D buttons.

<p align="center">
  <img src="screenshots/outfit.jpg" width="300" alt="Outfit screen" />
  &nbsp;&nbsp;
  <img src="screenshots/lookbook.jpg" width="300" alt="Lookbook screen" />
</p>

## What it does

- **Outfit:** Browse your tops, bottoms, shoes and extras with the arrows. **SHUFFLE** mixes them up like a slot machine, and **LOCK** keeps a piece in place while everything else changes.
- **Add clothes:** Take a photo or pick several from your gallery, then tap TOP, BOTTOM, SHOES or EXTRA for each one.
- **Closet:** See everything you own by type. Tap an item to rename it, change its type or delete it.
- **Lookbook:** **WEAR IT** saves the outfit with the date. **WEAR AGAIN** brings a saved look back.

Everything is saved on the phone. There is no account and no server.

## Run it

You need [Node.js](https://nodejs.org) and the Expo Go app on your phone.

```bash
npm install
npx expo start
```

Scan the QR code with Expo Go. Your phone and computer need to be on the same Wi-Fi network.

## Built with

Expo (React Native), Expo Image Picker, AsyncStorage and the VT323 pixel font.
