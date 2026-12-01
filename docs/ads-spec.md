# Akarattv advertising creative specification

Project brief: [README.md](./README.md).

Send this page with every advertising deal. It is the single source of truth for
file sizes, formats and delivery expectations.

## Slot sizes

Upload at least the width in the final column. Height only needs to match the
ratio; larger files are welcome as long as the ratio stays the same.

| Slot | Device | Display size | Ratio | Minimum upload |
| --- | --- | --- | --- | --- |
| Top banner | Desktop | 728 × 90 | 364:45 | 1456 × 180 |
| Top banner | Mobile | 320 × 100 | 16:5 | 640 × 200 |
| In-article | Desktop + mobile | 300 × 250 | 6:5 | 600 × 500 |
| Sidebar | Desktop only | 300 × 250 | 6:5 | 600 × 500 |
| Article end | Desktop | 728 × 90 | 364:45 | 1456 × 180 |
| Article end | Mobile | 320 × 100 | 16:5 | 640 × 200 |
| Between home sections | Desktop | 970 × 250 | 97:25 | 1940 × 500 |
| Between home sections | Mobile | 320 × 100 | 16:5 | 640 × 200 |
| Mobile bottom bar | Mobile only | 320 × 50 | 32:5 | 640 × 100 |
| Popup | Desktop + mobile | 400 × 500 | 4:5 | 800 × 1000 |

Slot keys never change, even when display sizes do.

## How many creatives to send

| Slot shape | Creative needed |
| --- | --- |
| Same size on desktop and mobile | One |
| Different sizes on desktop and mobile | One per breakpoint |
| Desktop only | Desktop creative only |
| Mobile only | Mobile creative only |

If a breakpoint has no creative, the ad will not appear at that breakpoint. We
never stretch a desktop banner onto a phone.

## Validation rules

- Aspect ratio must be within **2%** of the required ratio.
- Width must be at least the minimum upload width in the table.
- Accepted formats: **JPG, PNG, WebP, AVIF and GIF**.
- SVG is not accepted.
- Animated GIFs are supported because the original file is delivered to the
  browser. Generated image derivatives are not used for ad creatives.
- File weight limit: **500 KB** for banners and **1 MB** for popups.

Examples for a 6:5 slot with a 600px minimum:

- `600 × 500` — accepted
- `900 × 750` — accepted
- `600 × 496` — accepted, within the 2% tolerance
- `800 × 600` — rejected, wrong ratio
- `500 × 417` — rejected, below the minimum width

## Safe margins

Keep logos, prices and calls to action away from the edges. Treat the outer 5%
of each side as unsafe. Slots can render at slightly different crops on high
density screens, and the browser uses `object-fit: contain` so no creative is
cut off.

## Useful links

- Destination URLs must use `https://`.
- Every ad needs alt text in at least one supported language (Arabic or French).
- Ads are labelled and use `rel="sponsored noopener"`.
