import { TRACKS, wrapTrackIndex } from './playlist';
import {
  STORAGE_KEYS,
  readNumber,
  writeStorage,
  type KeyValueStore,
} from './storage';

export interface MusicState {
  enabled: boolean;
  loading: boolean;
  trackIndex: number;
  volume: number;
  error: string | null;
}

export type MusicListener = (state: MusicState) => void;

export class MusicController {
  private readonly audio: HTMLAudioElement;
  private readonly store: KeyValueStore | null;
  private readonly listener: MusicListener;
  private state: MusicState;

  constructor(store: KeyValueStore | null, listener: MusicListener) {
    this.store = store;
    this.listener = listener;
    this.audio = new Audio();
    this.audio.preload = 'none';
    this.audio.loop = false;

    const trackIndex = wrapTrackIndex(
      readNumber(store, STORAGE_KEYS.track, 0, 0, TRACKS.length - 1),
    );
    const volume = readNumber(store, STORAGE_KEYS.volume, 0.72, 0, 1);
    this.audio.volume = volume;
    this.state = {
      enabled: false,
      loading: false,
      trackIndex,
      volume,
      error: null,
    };

    this.audio.addEventListener('ended', this.handleEnded);
    this.audio.addEventListener('play', this.handlePlay);
    this.audio.addEventListener('pause', this.handlePause);
    this.audio.addEventListener('error', this.handleError);
  }

  getState(): MusicState {
    return { ...this.state };
  }

  async toggle(): Promise<void> {
    if (this.state.enabled) {
      this.audio.pause();
      return;
    }
    await this.playCurrent();
  }

  async playCurrent(): Promise<void> {
    const track = TRACKS[this.state.trackIndex];
    if (!track) return;

    this.audio.preload = 'auto';
    const resolvedSrc = new URL(track.src, document.baseURI).href;
    if (this.audio.src !== resolvedSrc) {
      this.audio.src = resolvedSrc;
      this.audio.load();
    }

    this.setState({ loading: true, error: null });
    try {
      await this.audio.play();
      this.setState({ loading: false, error: null });
    } catch {
      this.setState({
        loading: false,
        enabled: false,
        error: '浏览器阻止了播放，请再次点击音乐按钮。',
      });
    }
  }

  async next(): Promise<boolean> {
    return this.changeTrack(1);
  }

  async previous(): Promise<boolean> {
    return this.changeTrack(-1);
  }

  async selectTrack(index: number): Promise<void> {
    const wrapped = wrapTrackIndex(index);
    if (wrapped === this.state.trackIndex) {
      if (!this.state.enabled) await this.playCurrent();
      return;
    }
    this.state = { ...this.state, trackIndex: wrapped };
    writeStorage(this.store, STORAGE_KEYS.track, wrapped);
    this.emit();
    await this.playCurrent();
  }

  setVolume(volume: number): void {
    const safeVolume = Math.min(1, Math.max(0, volume));
    this.audio.volume = safeVolume;
    this.setState({ volume: safeVolume });
    writeStorage(this.store, STORAGE_KEYS.volume, safeVolume);
  }

  dispose(): void {
    this.audio.removeEventListener('ended', this.handleEnded);
    this.audio.removeEventListener('play', this.handlePlay);
    this.audio.removeEventListener('pause', this.handlePause);
    this.audio.removeEventListener('error', this.handleError);
    this.audio.pause();
    this.audio.removeAttribute('src');
    this.audio.load();
  }

  private async changeTrack(delta: number): Promise<boolean> {
    const wrapped = wrapTrackIndex(this.state.trackIndex, delta);
    this.state = { ...this.state, trackIndex: wrapped };
    writeStorage(this.store, STORAGE_KEYS.track, wrapped);
    this.emit();

    if (this.state.enabled || this.audio.hasAttribute('src')) {
      await this.playCurrent();
      return true;
    }
    return false;
  }

  private readonly handleEnded = (): void => {
    void this.next();
  };

  private readonly handlePlay = (): void => {
    this.setState({ enabled: true, loading: false, error: null });
  };

  private readonly handlePause = (): void => {
    if (this.state.enabled) this.setState({ enabled: false });
  };

  private readonly handleError = (): void => {
    if (!this.audio.src) return;
    this.setState({
      enabled: false,
      loading: false,
      error: '音乐暂时无法播放，请检查音频文件后重试。',
    });
  };

  private setState(patch: Partial<MusicState>): void {
    this.state = { ...this.state, ...patch };
    this.emit();
  }

  private emit(): void {
    this.listener(this.getState());
  }
}
