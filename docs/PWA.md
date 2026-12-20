# IRSSPL progressive web app

## Phones and tablets

The manifest permits portrait and landscape orientation. All apps load the shared responsive stylesheet. Viewport metadata supports device safe areas and keyboard-driven resizing where the browser supports it, while retaining pinch zoom.

Public registration cards use one column on phones and two columns on tablets. Portal navigation switches to a menu through 1024px. Form grids respond to available workspace width, and tab strips and table containers can scroll horizontally without widening the page.

The landing hero uses ordinary scrolling below 540px viewport height. Larger pinned sections also require sufficient width and height. This keeps controls reachable on landscape phones and in tablet split-screen windows. The full hero scroll animation returns on taller screens.

Browser viewport checks covered 320x740, 390x844, 768x1024, 1024x768 and 844x390. Physical device keyboards, notches and installed standalone mode still require device verification.

All five Next.js apps and the Vite landing site include manifests, branded PNG icons, a maskable icon, an Apple touch icon, service worker registration, an offline document and install controls.

## Installation

Open the site over HTTPS in production. Localhost is suitable for local testing. Supported browsers expose an Install IRSSPL button once their installation criteria are met. On iPhone or iPad, the button explains Safari's Share > Add to Home Screen flow. Installation is a user choice. Installed standalone windows hide the suggestion.

## Offline behavior

The worker caches only the offline document and the listed app icons. An unavailable page navigation displays the offline document with a retry link. Live pages, authentication responses, API data, JavaScript bundles and videos are not cached by this worker. The portals' existing scoped offline queues remain independent.

Full access to dashboards, authentication and live data requires a connection. Push notifications and full offline dashboards are not included.

## Updates

An updated worker waits while an existing app is open. The update notice asks the user to save work and choose Update app before the page reloads. Activation removes obsolete IRSSPL caches, including the previous broad page caches. Other applications' caches are preserved.

## Maintenance

Edit shared worker and offline markup in packages/ui/pwa. Run npm run pwa:generate to regenerate all public copies and icons. Icon generation reuses the existing IRSSPL vector emblem. Commit the generated outputs with their source changes.

Increment CACHE_NAME in the shared worker when changing the offline shell. Run npm run test:pwa, npm run typecheck, npm run build:all and npm run build before release. Service worker tests simulate online and offline fetches and check generated assets. Production service worker and manifest response headers are configured in each Next.js app. Configure equivalent no-cache headers for sw.js and manifest.webmanifest when hosting the Vite build.

## Device verification before release

## Responsive layout

The shared responsive stylesheet supports phone, tablet, landscape and split-screen widths. At 1024 CSS pixels and below, portals use a compact menu and sign-in uses a stacked layout. Dashboard grids respond to their available content width. Viewport metadata enables safe-area spacing and requests layout resizing for the software keyboard in supporting browsers. Pinch zoom remains available. Install suggestions hide while editing a form field.

Browser checks covered 360px and 390px phone widths, 768px tablet portrait, 1024px tablet landscape and 844px phone landscape. The shared portal shell was checked using temporary sample content. Real-device keyboard behavior, display cutouts and installed-app orientation should also be checked before release.

## Device verification before release

On the deployed HTTPS origin, install with a supported desktop browser and an iOS or Android device. Launch from the installed icon. After the first successful online visit, disconnect the device and navigate to a page to check the fallback. Reconnect and retry. Check an update with an unsaved form to verify that reload happens only after choosing Update app.

