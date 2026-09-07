# SIMULATION CONDITIONS

Generated: 2026-09-04 14:22:32

## Alloy System

- **Elements (5):** NI, CR, FE, NB, MO
- **Composition (balance NI: 54 wt%):**
  - CR: 19 wt%
  - FE: 19 wt%
  - NB: 5 wt%
  - MO: 3 wt%

## Phases

- **Phases considered (2):** LIQUID:L, FCC\_A1
- **Initial matrix phase:** LIQUID:L
- **Non-default grain/cycle counts:** FCC\_A1: 1000 grains

## Simulation Domain

- **Grid:** 500 × 1 × 500 points (2D: X-Z)
- **Grid spacing:** 0.5 µm
- **Physical domain size:** 250 µm × 0.5 µm × 250 µm
- **Boundary condition:** ADIABATIC\_X

## Process Conditions

- **Initial undercooling:** 0.0D0 K
- **Cooling rate:** -1000.0 K/s
- **Temperature gradient:** 1.0D6 K/m (X)
- **Isotherm pulling velocity (X):** 1e+3 µm/s (2000 grid points/s)
- **Time to cool from ITMAX (2000 K) to ITMIN (800 K):** 1.2 s

## Interfacial Energy

- **Solid-liquid (default, all phases):** 0.2485 J/m²
- **Solid-solid / grain boundary:** 0.2485 J/m²

## Nucleation

- **Nucleus radius:** 1 grid unit(s) (0.5 µm); minimum spacing between nuclei: 5 grid unit(s) (2.5 µm)
- **Nucleation check period:** every 50 step(s) (default, all phases)
- **Critical driving force for nucleation:** 6.5D6 J/m³ (default, all phases)
- **Nucleation-candidate site rate:** 0.008889 sites/(µm²·step) (default, all phases)

## Diffusion

- **Cross-diffusivity terms:** ignored (diagonal only)
- **Diffusion slowdown:** ON, triggered when LIQUID fraction is below 0.01 (factor 0.1)

## Interfacial Anisotropy

- **LIQUID:L:** 0 (isotropic)
- **FCC\_A1:** 4 (cubic)

## Output & Diagnostics

- **Saved output:** VTK fields (ALL\_I, ASCII), PPM images (PHASEFIELD)
- **Save interval:** every 1000 steps; log interval: every 100 steps
