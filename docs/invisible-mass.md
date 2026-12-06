# Invisible Mass: gravitational lensing lab

An original dependency-free Canvas world, integrated through the existing local iframe catalog. Route after deployment: /world/invisible-mass. The cover is an illustration, not an observation or screenshot.

## Model
Fixed angular-diameter distances, angles normalized by the reference Einstein angle, and mass m=M/Mref. In geometric optics, the circular lens maps image-plane position θ to source β=θ−mθ/(|θ|²+a²), where a is a nonnegative core angle. At a=0 this is the standard point-mass model; the cored version corresponds to a projected Plummer-like mass distribution with enclosed mass proportional to r²/(r²+a²). The nonzero tangential critical circle has radius sqrt(m−a²) when m>a². No claim is made that there are no radial critical curves. Analytic point-image markers are shown only when a=0. Exact alignment has divergent point-source magnification, not divergent finite-source flux.

The 320×320 inverse map samples the source intensity at each observed angle; identical square grids permit a finite-grid flux ratio. The display applies the same square-root brightness transfer to both images for visibility; the flux uses raw brightness. Pixel sampling and field clipping limit accuracy. This is not a full GR ray tracer, real survey, mass reconstruction, or dark-matter detection. A transparent point/cored lens omits foreground light, extinction, instrumental PSF, noise, external shear and additional planes.

Reference: Swinburne COSMOS, Schwarzschild Lens (https://astronomy.swin.edu.au/cosmos/S/Schwarzschild+Lens).

## Performance and controls
Reusable typed-array ray maps and ImageData buffers; geometry is recomputed only when mass/core changes. Source and image buffers cache their parameter keys. Resizing or toggling guides reuses both images. No continuous animation; interaction redraws coalesce in requestAnimationFrame and hidden-tab requests suspend. Responsive stacked view and native keyboard-accessible inputs; touch scrolling remains enabled. Dragging in the source plane is optional.

## Verification
Run node --test tests/lens-lab.test.mjs and node --check public/games/lens-lab/lab.mjs. Standalone checks cover identity, alignment, two-image roots, core transition, magnification and cache consistency. Full application build and integration/browser deployment need project dependencies and hosting access. The focused test is deliberately standalone to avoid editing the same package.json test-script line as pending world PRs.
