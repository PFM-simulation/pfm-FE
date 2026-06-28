// CSS 모듈 타입 선언
declare module '*.css' {
  const content: { [className: string]: string };
  export default content;
}

declare module '@kitware/vtk.js/Rendering/Profiles/Geometry';

declare module 'quill-image-resize-module-react';
