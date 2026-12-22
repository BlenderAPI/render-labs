# Third-Party Notices

This repository incorporates or derives mathematical constants and datasets from the following third-party sources. Their original licenses and copyright notices are preserved below.

---

## 1. BakingLab `ACES.hlsl` (MIT License)

Used for the ACES Hill sRGB-to-AP1 input matrix, RRT+ODT rational polynomial fit, and AP1-to-sRGB output matrix in [`packages/tone-mapping/toneMappingMath.ts`](./packages/tone-mapping/toneMappingMath.ts).

Original implementation by Stephen Hill (`@self_shadow`), Matt Pettineo (`@MyNameIsMJP`), and David Neubelt (TheRealMJP/BakingLab).

```text
MIT License

Copyright (c) 2016 MJP

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

---

## 2. Minimal AgX (MIT License)

Used for the AgX inset/outset matrices and 6th-order polynomial contrast approximation in [`packages/tone-mapping/toneMappingMath.ts`](./packages/tone-mapping/toneMappingMath.ts) (based on Troy Sobotka's AgX display transform).

```text
MIT License

Copyright (c) 2024 Missing Deadlines (Benjamin Wrensch)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

---

## 3. RefractiveIndex.INFO Optical Constants Database (CC0 1.0)

Used for the measured complex conductor `(n, k)` and dielectric `nD` / Abbe optical tables in [`packages/fresnel-ggx/pbrOpticalConstants.ts`](./packages/fresnel-ggx/pbrOpticalConstants.ts) (pinned to commit `e6d15e364f70de1cad8a96a20f75689f2fba8b21`, CC0 1.0 Public Domain Dedication, with full per-material bibliographic citations preserved inline).

---

Copyright (c) 2026 [Arcmira Inc.](https://arcmira.com) ([BlenderAPI](https://blenderapi.com)).
