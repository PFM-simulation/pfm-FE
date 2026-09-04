import macro from '@kitware/vtk.js/macros.js';
import vtkWebGPUCellArrayMapper from '@kitware/vtk.js/Rendering/WebGPU/CellArrayMapper.js';
import vtkWebGPUPolyDataMapper from '@kitware/vtk.js/Rendering/WebGPU/PolyDataMapper.js';
import { registerOverride } from '@kitware/vtk.js/Rendering/WebGPU/ViewNodeFactory.js';

interface VtkWebGpuActorProperty {
  getLighting: () => boolean;
}

interface VtkWebGpuActorRenderable {
  getProperty: () => VtkWebGpuActorProperty;
}

interface VtkWebGpuActorViewNode {
  getRenderable: () => VtkWebGpuActorRenderable;
}

interface VtkWebGpuVertexInput {
  removeBufferIfPresent: (name: string) => void;
}

interface VtkWebGpuCellArrayMapperPublicApi {
  buildVertexInput: () => void;
  getFirstAncestorOfType: (type: string) => VtkWebGpuActorViewNode | null;
  getVertexInput: () => VtkWebGpuVertexInput;
}

interface VtkWebGpuCellArrayMapperModel {
  _usesCellNormals: boolean;
  classHierarchy: string[];
  is2D: boolean;
}

interface VtkWebGpuPolyDataMapperPublicApi {
  createCellArrayMapper: () => unknown;
}

interface VtkWebGpuPolyDataMapperModel {
  classHierarchy: string[];
}

/**
 * vtk.js WebGPU 34.x derives surface lighting from the presence of normals and
 * does not consult vtkProperty.lighting. Removing normals only for explicitly
 * unlit actors makes its existing flat scalar-color shader path authoritative.
 */
function extendUnlitCellArrayMapper(
  publicApiObject: object,
  modelObject: object,
  initialValues: object,
) {
  vtkWebGPUCellArrayMapper.extend(publicApiObject, modelObject, initialValues);

  const publicAPI = publicApiObject as VtkWebGpuCellArrayMapperPublicApi;
  const model = modelObject as VtkWebGpuCellArrayMapperModel;
  const buildVertexInput = publicAPI.buildVertexInput;
  model.classHierarchy.push('vtkWebGPUUnlitCellArrayMapper');

  publicAPI.buildVertexInput = () => {
    const property = publicAPI
      .getFirstAncestorOfType('vtkWebGPUActor')
      ?.getRenderable()
      .getProperty();
    if (property?.getLighting() !== false) {
      buildVertexInput();
      return;
    }

    // In vtk.js 34.x this flag gates generated surface normals inside
    // buildVertexInput. Restore it before UBO and pipeline updates continue.
    const was2D = model.is2D;
    model.is2D = true;
    try {
      buildVertexInput();
    } finally {
      model.is2D = was2D;
    }

    // Also clear any normal left by a future/internal mapper implementation.
    publicAPI.getVertexInput().removeBufferIfPresent('normalMC');
    model._usesCellNormals = false;
  };
}

const newUnlitCellArrayMapper = macro.newInstance(
  extendUnlitCellArrayMapper,
  'vtkWebGPUUnlitCellArrayMapper',
);

function extendUnlitPolyDataMapper(
  publicApiObject: object,
  modelObject: object,
  initialValues: object,
) {
  vtkWebGPUPolyDataMapper.extend(publicApiObject, modelObject, initialValues);

  const publicAPI = publicApiObject as VtkWebGpuPolyDataMapperPublicApi;
  const model = modelObject as VtkWebGpuPolyDataMapperModel;
  model.classHierarchy.push('vtkWebGPUUnlitPolyDataMapper');
  publicAPI.createCellArrayMapper = () => newUnlitCellArrayMapper();
}

const newUnlitPolyDataMapper = macro.newInstance(
  extendUnlitPolyDataMapper,
  'vtkWebGPUUnlitPolyDataMapper',
);

// Registration happens before VtkResultViewer creates its render window.
registerOverride('vtkMapper', newUnlitPolyDataMapper);
