// Type declarations for optional native modules
declare module 'rnnoise-wasm' {
  export interface RNNoiseModule {
    createDenoiser: (sampleRate: number) => {
      process: (input: Float32Array) => Float32Array;
      destroy: () => void;
      getNoiseLevel: () => number;
    };
  }
  export const createDenoiser: (sampleRate: number) => {
    process: (input: Float32Array) => Float32Array;
    destroy: () => void;
    getNoiseLevel: () => number;
  };
  const rnnoise: RNNoiseModule;
  export default rnnoise;
}

declare module '@silero/vad' {
  export interface SileroVADModule {
    load: () => Promise<{
      model: any;
      utils: {
        getSpeechTimestamps: (audio: Float32Array, model: any, options: any) => any[];
        saveAudio: (audio: Float32Array, path: string) => void;
        readAudio: (path: string) => Float32Array;
        VADIterator: new (model: any, options: any) => any;
      };
    }>;
  }
  export const load: () => Promise<{
    model: any;
    utils: {
      getSpeechTimestamps: (audio: Float32Array, model: any, options: any) => any[];
      saveAudio: (audio: Float32Array, path: string) => void;
      readAudio: (path: string) => Float32Array;
      VADIterator: new (model: any, options: any) => any;
    };
  }>;
  const silero: SileroVADModule;
  export default silero;
}