# sprig. — Immersive 3D Botanical Soda Experience

An interactive real-time 3D beverage e-commerce experience built with React, TypeScript, Three.js, custom GLSL shaders, GSAP, Motion, Zustand, Tailwind CSS, Web Audio API, and an Express validation server.

## Features

- **Composite Photorealistic 3D Soda Can**: 9-part procedural 330ml aluminium can (`LatheGeometry`, brushed shoulder/neck, rolled rim, recessed lid, beveled pull-tab, concave base, 1024px printed botanical wrap labels, procedural condensation normal/roughness maps, and 3D chilled water droplets) lit by `RoomEnvironment` PMREM + studio key, rim, hemisphere, and `RectAreaLight` softboxes.
- **Interactive Spring Can Physics**: Drag or touch the can to rotate, tilt, and displace the liquid surface with wake ripples, secondary release splashes, and spring-damped return.
- **Custom GLSL 3D Liquid Environment**: Subdivided water surface with layered directional waves, circular damped impact ripples, Fresnel reflections, specular studio highlights, underwater depth attenuation, rising micro-bubbles, and object-pooled instanced splash droplets.
- **Interrupt-Safe Flavour Transition Engine**: Coordinated GSAP timeline + curved rising liquid transition curtain across all four flavours (**Rhubarb & pink peppercorn**, **Passionfruit & lime leaf**, **Butterfly pea & lemon**, **Cucumber & elderflower**) with zero screen flashes.
- **Floating 3D Botanical Ingredients**: Distinct procedural 3D botanicals per flavour (rhubarb stems, pink grapefruit, passionfruit halves, kaffir lime leaves, butterfly pea blossoms, lemon wheels, cucumber slices, elderflower clusters, sea salt) that bob and scatter on impact.
- **Your Fridge Cart Drawer & Custom 12-Pack Builder**: Interactive dark metallic miniature refrigerator displaying 12 chilled cans per shelf row, kraft cardboard 6×2 12-can mix carton with random fill & reset, persistent Zustand cart state, and server-validated demo checkout (`POST /api/checkout`) with animated `"Cheers."` confirmation.
- **Procedural Web Audio & WebGL Fallback**: Sound off by default; procedural splash, bubble, click, can-drop, and checkout fizz synthesis on opt-in, plus a graceful non-WebGL fallback stage.

## Commands

```bash
npm install
npm run dev      # Starts Express + Vite dev server on http://localhost:3000
npm run lint     # TypeScript type-check (tsc --noEmit)
npm run build    # Production Vite build
```

## Asset & Demo Notice

All 3D models, botanical wrap label textures, condensation maps, and Web Audio effects are procedurally generated in code with zero external asset URLs. Product nutritional figures, stockist copy, and checkout totals represent configurable demo data; no real payment information is collected.
