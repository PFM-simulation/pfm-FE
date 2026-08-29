export const VISUALIZATION_COLORMAPS = ['coolwarm', 'viridis', 'jet', 'grayscale'] as const;

export type VisualizationColormap = (typeof VISUALIZATION_COLORMAPS)[number];
