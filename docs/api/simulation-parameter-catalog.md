# Lab Simulation Parameter Catalog

## Purpose and contract boundary

This document is the project specification for the Lab simulation parameter catalog used by the `/simulation2` parameter editor. The code source is `lib/api/labSimulationParameterCatalog.ts`.

- The catalog contains 12 ordered UI categories and 133 exact key-label entries.
- A catalog `key` is case-sensitive and is preserved exactly when it becomes a key in the simulation `parameters` request object.
- A catalog `label` and its category id/label are presentation metadata only. They are not sent on the wire.
- `EditableSimulationParameters.values` is a frontend view-model map. There is no `values` wrapper in the request DTO; accepted entries are spread into `parameters` by `buildUpdateSimulationBody`.
- Every entry, including `COOLRATE`, `IMORI`, `JMORI`, and `KMORI`, is edited through the same catalog field boundary.
- Null, blank-string, empty-array, and empty-object values are omitted from the non-null dictionary. The frontend does not invent a default for an omitted value. If no compatible catalog entry remains, the PATCH container is `parameters: null`.
- Unfilled catalog and core values do not disable Save or Run after a simulation has been saved. The frontend omits blank values, preserves incomplete numeric text locally, and lets backend validation remain authoritative.
- Manual parameter drafts, including the draft before the first backend simulation is created, are saved on each input change in the parameter-only browser `localStorage` store.
- The supplied catalog does not define value type, unit, default, requiredness, nullability, enum values, or numeric range. The frontend must not infer those rules from the English label; backend validation remains authoritative.
- `WFi` and every `PHi` spelling are literal catalog keys. The frontend does not expand or rewrite `i` without a separately confirmed contract.
- Historical spellings and casing are intentional contract data until an explicit contract revision says otherwise. In particular, preserve `LATENT_HEAR_FACTOR`, and treat `Vm_AL` and `VM_Al` as two distinct case-sensitive keys.
- `parameters.contract` and the former typed fields (`inputTemplate`, `simulationType`, `alloySystem`, `composition`, `dimension`, `coolingRate`, `gridSize`, `mpiPartition`) are not current catalog keys and must never be sent. A legacy read migration may convert only values with an explicit mapping to this catalog; all other legacy values are discarded. If discarding incompatible legacy values leaves no catalog entry, Save and pre-Run synchronization send `parameters: null` to clear the stored legacy payload.

## Category order and entry counts

| Order | Category | Entry count |
| --- | --- | ---: |
| 1 | Elements & Composition | 4 |
| 2 | Phases | 6 |
| 3 | Grains | 15 |
| 4 | Nucleation | 20 |
| 5 | Process Conditions | 13 |
| 6 | Domain & Grid | 10 |
| 7 | Phase-Field Parameters | 8 |
| 8 | Anisotropy | 23 |
| 9 | Thermodynamics | 4 |
| 10 | Diffusion | 7 |
| 11 | Molar Volumes | 4 |
| 12 | Output Configuration | 19 |
|  | Total | 133 |

## 1. Elements & Composition

| Exact key | UI label |
| --- | --- |
| `nABT` | Number of alloy elements |
| `AB1` | Alloy element |
| `AB2` | Alloy element |
| `WFi` | Weight fraction of alloy element |

## 2. Phases

| Exact key | UI label |
| --- | --- |
| `nPHAT` | Number of phases |
| `PH1` | Phase |
| `PH2` | Phase |
| `PH3` | Phase |
| `Matrix` | Initial matrix phase |
| `Primary` | Primary phase |

## 3. Grains

| Exact key | UI label |
| --- | --- |
| `NG1` | Number of grain orientations for phase |
| `NG2` | Number of grain orientations for phase |
| `NG3` | Number of grain orientations for phase |
| `CYCLE1` | Number of nucleation cycles for phase |
| `CYCLE2` | Number of nucleation cycles for phase |
| `CYCLE3` | Number of nucleation cycles for phase |
| `THETA1_X1` | X Euler angle of grain orientation |
| `THETA1_Y1` | Y Euler angle of grain orientation |
| `THETA1_Z1` | Z Euler angle of grain orientation |
| `THETA2_X1` | X Euler angle of grain orientation |
| `THETA2_Y1` | Y Euler angle of grain orientation |
| `THETA2_Z1` | Z Euler angle of grain orientation |
| `THETA3_X1` | X Euler angle of grain orientation |
| `THETA3_Y1` | Y Euler angle of grain orientation |
| `THETA3_Z1` | Z Euler angle of grain orientation |

## 4. Nucleation

| Exact key | UI label |
| --- | --- |
| `IRAD` | Nucleus radius in grid units |
| `IWALL` | Nucleation position constraint in X direction |
| `JWALL` | Nucleation position constraint in Y direction |
| `KWALL` | Nucleation position constraint in Z direction |
| `NUCL_BAN_RADIUS` | Default nucleation exclusion radius |
| `NUCL_BAN_RADIUS_PHi` | Nucleation exclusion radius for phase |
| `NPERIOD` | Nucleation check interval |
| `NPERIOD_PHi` | Nucleation check interval for phase |
| `CRITDF` | Critical driving force for nucleation |
| `CRITDF_PHi` | Critical driving force for nucleation of phase |
| `TUNDER` | Nucleation undercooling |
| `NUCL_STEPS_FNAME_PHi` | Nucleation step file for phase |
| `HETERO_NUCL_SPOT_SWITCH` | Heterogeneous nucleation site control switch |
| `HETERO_NUCL_PLANE` | Heterogeneous nucleation plane |
| `HETERO_NUCL_SPACING` | Heterogeneous nucleation site spacing |
| `HETERO_NUCL_POSITION_SHIFT` | Heterogeneous nucleation site position shift |
| `HETERO_NUCL_RADIUS` | Heterogeneous nucleation site radius |
| `HETERO_NUCL_CRITDF_FACTOR` | Heterogeneous nucleation driving force factor |
| `TERMINATION_MATRIX_FRACTION` | Matrix fraction for simulation termination |
| `ANTITRAPPING_PHi` | Anti-trapping current control for phase |

## 5. Process Conditions

| Exact key | UI label |
| --- | --- |
| `TSTART` | Forced starting temperature |
| `COOLRATE` | Cooling rate |
| `TEMGRAD` | Temperature gradient |
| `TEMGRADX` | Temperature gradient in X direction |
| `TEMGRADY` | Temperature gradient in Y direction |
| `TEMGRADZ` | Temperature gradient in Z direction |
| `LATENT_HEAT_SWITCH` | Latent heat calculation switch |
| `LATENT_HEAT_MODE` | Latent heat calculation mode |
| `LATENT_HEAR_FACTOR` | Latent heat scaling factor |
| `TEMP_PROFILE_FILE` | Temperature profile file |
| `TEMP_PROFILE_FORMAT` | Temperature profile data format |
| `TEMP_PROFILE_UNIT` | Temperature profile unit system |
| `TEMP_PROFILE_3_R_RADIUS` | Radius for radial temperature profile |

## 6. Domain & Grid

| Exact key | UI label |
| --- | --- |
| `IMORI` | Number of grid points in X direction |
| `JMORI` | Number of grid points in Y direction |
| `KMORI` | Number of grid points in Z direction |
| `NPX` | Number of MPI partitions in X direction |
| `NPY` | Number of MPI partitions in Y direction |
| `NPZ` | Number of MPI partitions in Z direction |
| `DXL` | Grid spacing in X direction |
| `DYL` | Grid spacing in Y direction |
| `DZL` | Grid spacing in Z direction |
| `BCTYPE` | Boundary condition type |

## 7. Phase-Field Parameters

| Exact key | UI label |
| --- | --- |
| `WIDTHINT` | Phase-field interface width |
| `AAA2` | Anti-trapping current parameter |
| `SIGMASL` | Solid-liquid interface energy |
| `SIGMASL_PHi` | Solid-liquid interface energy for phase |
| `SIGMASS` | Grain boundary energy |
| `GBMOB` | Grain boundary mobility |
| `CNOISE1` | Interfacial concentration noise amplitude |
| `TIFACTOR` | Time integration stability factor |

## 8. Anisotropy

| Exact key | UI label |
| --- | --- |
| `ROT_NOTATION` | Crystal orientation notation |
| `NFOLD` | Crystal anisotropy symmetry order |
| `NFOLD_PHi` | Anisotropy symmetry order for phase |
| `EPS2` | Two-fold anisotropy strength |
| `EPS4` | Four-fold anisotropy strength |
| `EPS6` | Six-fold anisotropy strength |
| `EPS111` | Anisotropy strength for 111 orientation |
| `CUSP111` | Cusp parameter for 111 orientation |
| `EPS100` | Anisotropy strength for 100 orientation |
| `CUSP100` | Cusp parameter for 100 orientation |
| `PPG` | Six-fold interface energy anisotropy coefficient |
| `QQG` | Six-fold interface energy anisotropy coefficient |
| `EEEPK` | Interface kinetic anisotropy strength |
| `PPK` | Six-fold interface kinetic anisotropy coefficient |
| `QQK` | Six-fold interface kinetic anisotropy coefficient |
| `BMMMU2` | Two-fold interface mobility coefficient |
| `BMMMU4` | Four-fold interface mobility coefficient |
| `BMMMU6` | Six-fold interface mobility coefficient |
| `BMMMU111` | Interface mobility coefficient for 111 orientation |
| `BMMMU100` | Interface mobility coefficient for 100 orientation |
| `ANISOTROPY_FNAME` | Custom anisotropy parameter file |
| `MOB_ANISO_FNAME` | Custom mobility anisotropy parameter file |
| `ANISO_999_MOB_ORDER` | Mobility anisotropy order for custom anisotropy |

## 9. Thermodynamics

| Exact key | UI label |
| --- | --- |
| `ITMIN` | Minimum temperature for thermodynamic calculation |
| `ITMAX` | Maximum temperature for thermodynamic calculation |
| `NSPA` | Thermodynamic calculation interval |
| `LSTAR` | Thermodynamic extrapolation start step |

## 10. Diffusion

| Exact key | UI label |
| --- | --- |
| `IDIAG` | Diagonal diffusivity calculation option |
| `DIFFUSIVITY_FNAME` | Diffusivity parameter file |
| `DIFFUSION_SLOWDOWN_SWITCH` | Diffusion slowdown switch |
| `DIFFUSION_SLOWDOWN_TRIGGER_PHASE` | Phase used to trigger diffusion slowdown |
| `DIFFUSION_SLOWDOWN_TRIGGER_MODE` | Condition for diffusion slowdown |
| `DIFFUSION_SLOWDOWN_TRIGGER_PFRACTION` | Phase fraction threshold for diffusion slowdown |
| `DIFFUSION_SLOWDOWN_FACTOR` | Diffusion slowdown factor |

## 11. Molar Volumes

| Exact key | UI label |
| --- | --- |
| `Vm_AL` | Molar volume of Al |
| `Vm_SI` | Molar volume of Si |
| `VM_Zn` | Molar volume of Zn |
| `VM_Al` | Molar volume of Al |

## 12. Output Configuration

| Exact key | UI label |
| --- | --- |
| `M_BASIC` | Basic output interval |
| `M_GRAPHIC` | Field data output interval |
| `M_MEMORY` | Integrated data output interval |
| `OUTPUT_VTK` | VTK output switch |
| `VTK_DATA_LIST` | Data included in VTK output |
| `VTK_LENGTH_UNIT` | Length unit for VTK output |
| `VTK_TIME_UNIT` | Time unit for VTK output |
| `VTK_FLOAT_FORMAT` | Numeric format for VTK output |
| `OUTPUT_VTK_DBG` | VTK debug output switch |
| `OUTPUT_RAW` | Raw data output switch |
| `RAW_DATA_LIST` | Data included in raw output |
| `OUTPUT_GA` | GA output switch |
| `OUTPUT_PPM_IMAGE` | PPM image output switch |
| `PPM_IMAGE_DATA_LIST` | Data included in PPM image output |
| `EBSD_VIEW_DIRECTION` | Viewing direction for EBSD image |
| `GB_MISORI_THRESHOLD` | Grain boundary misorientation threshold |
| `PERF_MONITOR` | Performance monitoring switch |
| `M_PERF` | Performance monitoring interval |
| `PERF_DISPLAY_MODE` | Performance information display mode |
