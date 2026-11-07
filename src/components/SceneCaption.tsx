import { useEffect, useState } from 'react';
import { watchVideoTime } from '../lib/videoClock';
import { STUDIO_COPY } from '../copy';
import { ActionIcon } from './ActionIcon';
import type { Scene } from '../genres';

type VideoRef = React.RefObject<HTMLVideoElement | null>;

/** 영상 시각이 [start, end) 안에 있는지 프레임마다 본다. 페이드 없이 그 시각에 정확히 나타났다 사라진다. */
function useVideoWindow(videoRef: VideoRef, start: number, end: number, enabled: boolean): boolean {
  const [inside, setInside] = useState(false);
  useEffect(() => {
    const v = videoRef.current;
    if (!enabled || !v) {
      setInside(false);
      return;
    }
    return watchVideoTime(v, (time) => setInside(time >= start && time < end));
  }, [enabled, start, end, videoRef]);
  return enabled && inside;
}

/**
 * 상대 대사 자막 — 넷플릭스식으로 영상 위에 띄운다(app-plan §2-3, 대표님 10/11
 * «넷플릭스 자막하고 똑같게, 당연히 영상은 클리어해야 된다»). 원판·완성본에는 굽지 않는다.
 * 영상 시각에 정확히 맞춰 나타났다 사라진다(페이드 없음). 브라우저 기본 자막(`<track>`)은
 * 쓰지 않는다 — iOS 사파리·인앱 브라우저마다 그림자·위치가 달라 모양을 고정할 수 없다.
 */
export function SceneCaption({ scene, videoRef, enabled }: { scene: Scene; videoRef: VideoRef; enabled: boolean }) {
  const line = scene.partnerLine;
  const visible = useVideoWindow(videoRef, line?.start ?? 0, line?.end ?? 0, enabled && Boolean(line));
  if (!visible || !line) return null;
  return <div className="scene-caption" data-testid="scene-caption"><span>{line.text}</span></div>;
}

/**
 * 미리보기의 아이 대사 구간 문구(11/7 Bumm님 «멈추고 321은 빼고 … 문구만 주고 그냥 쭉 멈춤없이 지나가게 해서 아 ~ 하게»).
 * 영상을 멈추거나 어둡게 하지 않고 글자만 얹는다. 구간은 장면 시간표(scene.pause · voiceWindow)라 영상이 바뀌어도 고칠 곳이 없다.
 */
export function SceneTurnCue({ scene, videoRef, enabled }: { scene: Scene; videoRef: VideoRef; enabled: boolean }) {
  if (!useVideoWindow(videoRef, scene.pause, scene.pause + scene.voiceWindow, enabled)) return null;
  return <div className="scene-turn-cue" role="status"><ActionIcon name="mic" /><span>{STUDIO_COPY.lineNow}</span></div>;
}
