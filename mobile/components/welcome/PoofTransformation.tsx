import { useEffect, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Svg, { Circle, Ellipse, G, Image as SvgImage, Path } from 'react-native-svg';

import { outlinePath } from '@/lib/shapeMorph';
import { greetingArt, shoulderX } from './poofGreetingArt';
import { poses, swellingTip } from './poofStoryboard';

// Sampled from the opaque body, linework and ground shadow of poof-mascot.png.
const cyan = '#01BBFC';
const ink = '#000000';
const shadow = '#C4D4FA';

const openingLeadMs = 270;
const greetingBeat = 2870;
export const POOF_GREETING_MS = openingLeadMs + greetingBeat;
const drawings = [...poses, swellingTip];

// Each beat registers the body drawing, the floating dot and the height of the eyes.
const beats = [
  // time, pose, dot x, dot y, dot radius, eye line
  [0, 0, 194, 101, 11, 130],
  [180, 0, 194, 101, 11, 130],
  [410, 1, 190, 94, 12, 130],
  [550, poses.length, 187, 90, 13, 130],
  [820, 2, 181, 79, 17, 130],
  [1050, 3, 167, 68, 18, 130],
  [1210, 4, 157, 63, 19, 130],
  [1370, 5, 150, 60, 18, 130],
  [1510, 6, 146, 58, 18, 130],
  [1670, 7, 144, 55, 18, 130],
  [1850, 14, 153.5, 40, 14, 132],
] as const;

const bodyComplete = beats[beats.length - 1]![0];
const capLanded = 2680;
const end = 4390;
// Interpolate all landmarks on the same clock. Shared tangents carry velocity
// through each drawing, while a held pose or a change of direction eases to rest.
const tracks = beats.map(([, pose, ...features]) => [...features, ...drawings[pose]!]);
const tangents = tracks.map((point, i) => point.map((value, k) => {
  if (i === 0 || i === tracks.length - 1) return 0;
  const incoming = (value - tracks[i - 1]![k]!) / (beats[i]![0] - beats[i - 1]![0]);
  const outgoing = (tracks[i + 1]![k]! - value) / (beats[i + 1]![0] - beats[i]![0]);
  return incoming * outgoing > 0 ? 2 * incoming * outgoing / (incoming + outgoing) : 0;
}));

function poseAt(time: number) {
  const i = Math.max(1, beats.findIndex(beat => beat[0] >= time));
  const start = beats[i - 1]![0];
  const duration = beats[i]![0] - start;
  const t = (time - start) / duration;
  const blend = t * t * (3 - 2 * t);
  const startWeight = duration * t * (1 - t) ** 2;
  const endWeight = duration * t * t * (t - 1);
  return tracks[i - 1]!.map((value, k) =>
    value + (tracks[i]![k]! - value) * blend
    + tangents[i - 1]![k]! * startWeight + tangents[i]![k]! * endWeight);
}

function ramp(time: number, start: number, finish: number) {
  const t = Math.max(0, Math.min(1, (time - start) / (finish - start)));
  return t * t * (3 - 2 * t);
}

export function PoofTransformation({ still }: { still: boolean }) {
  const [elapsed, setElapsed] = useState(0);
  const [artReady, setArtReady] = useState(false);
  useEffect(() => {
    if (still) return;
    let first: number | undefined;
    let frame: number;
    function draw(now: number) {
      first ??= now;
      const time = Math.min(now - first, openingLeadMs + end);
      setElapsed(time);
      if (time < openingLeadMs + end) frame = requestAnimationFrame(draw);
    }
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [still]);

  const time = still ? end : Math.max(0, elapsed - openingLeadMs);
  // Rock about the base before swelling, carrying the last swing into the bend.
  const tilt = still ? 0 : -12 * ramp(elapsed, 80, 255) + 21 * ramp(elapsed, 255, 450)
    - 13 * ramp(elapsed, 450, 640) + 4 * ramp(elapsed, 640, 825);
  const [dotX, dotY, dotRadius, eyeY = 130, ...outline] = poseAt(Math.min(time, bodyComplete));
  const body = outlinePath(outline);
  const face = ramp(time, 1620, 1790);
  const settle = ramp(time, 1670, bodyComplete);
  const reveal = still ? 1 : artReady ? ramp(time, 1750, bodyComplete) : 0;

  // The cap springs out, hangs clear of the head, then falls into its PNG position.
  const launch = ramp(time, 2010, 2260);
  const fall = ramp(time, 2400, 2680);
  const flight = launch * (1 - fall);
  const capScale = .08 + .92 * ramp(time, 2010, 2220);
  const capTransform = `translate(${118 - 12 * flight} ${79 - 46 * flight}) rotate(${5 * flight}) scale(${capScale}) translate(-118 -79)`;
  const puff = Math.sin(Math.PI * ramp(time, 820, 1450));
  const wink = ramp(time, 3120, 3230) * (1 - ramp(time, 3340, 3430));
  const jump = Math.sin(Math.PI * ramp(time, 3480, 3940));
  const crouch = Math.sin(Math.PI * ramp(time, 3330, 3480))
    + .65 * Math.sin(Math.PI * ramp(time, 3940, 4100));
  const breeze = Math.abs(tilt) / 12 + puff;
  const wave = ramp(time, greetingBeat, 3040) - 1.8 * ramp(time, 3040, 3240)
    + 1.35 * ramp(time, 3240, 3410) - .55 * ramp(time, 3410, 3570);
  // The intact PNG is on screen at touchdown and at rest. Between these
  // holds the registered PNG layers move about the shoulder, eye and feet.
  const acting = !still && time >= greetingBeat && time < 4120;
  const useLayers = !still && (time < capLanded || acting);
  const joy = ramp(time, 3470, 3600) * (1 - ramp(time, 3850, 3980));

  return <View testID="welcome-poof-meet" style={styles.stage}>
    {reveal < 1 && <Svg width={280} height={260} viewBox="0 0 280 260">
      <G opacity={1 - reveal * reveal}>
        <Ellipse cx={140 - 10 * settle} cy={230 - 14 * settle} rx={48 + 40 * settle} ry={3.6 + 3.2 * settle} fill={shadow} opacity={.35 + .65 * settle} />
        <G testID="welcome-morph" transform={`rotate(${tilt} 139 195)`}>
          <Path d={body} fill={cyan} />
          <Circle cx={dotX} cy={dotY} r={dotRadius} fill={cyan} />
        </G>
        <G opacity={puff} fill={cyan}>
          <Circle cx={67 - 16 * puff} cy={115 - 12 * puff} r={7 * puff} />
          <Circle cx={215 + 15 * puff} cy={124 - 14 * puff} r={5 * puff} />
          <Circle cx={68 - 7 * puff} cy={184 + 7 * puff} r={3 * puff} />
        </G>
        <G fill="none" stroke={cyan} strokeWidth={2.8} strokeLinecap="round" opacity={breeze}>
          <Path d="M54 121 Q54 110 61 103 M229 154 Q236 162 231 170" />
        </G>
        <G transform={`translate(${140 - 2 * settle} ${eyeY})`} opacity={face} fill={ink}>
          <Ellipse cx={-16} cy={0} rx={4.3} ry={5.1} />
          <Ellipse cx={21} cy={-3} rx={4.3} ry={5.1} />
          <Path d="M-5 8 Q3 14 13 5 Q7 17 -5 8Z" stroke={ink} strokeWidth={2.5} strokeLinejoin="round" />
          <Path d="M-37 25 Q-27 49 -45 53" fill="none" stroke={ink} strokeWidth={3.4} strokeLinecap="round" opacity={settle} />
        </G>
      </G>
    </Svg>}
    {!still && <Svg testID="welcome-poof-greeting" width={280} height={260} style={StyleSheet.absoluteFill} viewBox="0 0 280 260">
      <G opacity={useLayers ? reveal : 0}>
        <G transform={`translate(130 216) scale(${1 - .17 * jump} ${1 - .12 * jump}) translate(-130 -216)`}>
          <SvgImage {...greetingArt.shadow} opacity={1 - jump} />
          <Ellipse cx={130} cy={216} rx={88} ry={7.2} fill={shadow} opacity={jump} />
        </G>
        <G transform={`translate(140 ${218 - 23 * jump}) scale(${1 + .035 * crouch} ${1 - .075 * crouch}) translate(-140 -218)`}>
          <SvgImage {...greetingArt.body} />
          <G transform={`translate(${13 * flight} ${-14 * flight})`}><SvgImage {...greetingArt.dot} /></G>
          {time > 2010 && <G testID="welcome-mortarboard" transform={capTransform}><SvgImage {...greetingArt.cap} /></G>}
          <G transform={`translate(${shoulderX} 0) skewY(${-16 * wave}) translate(${-shoulderX} 0)`}>
            <SvgImage {...greetingArt.hand} />
          </G>
          <SvgImage {...greetingArt.eye} />
          <SvgImage {...greetingArt.wink} opacity={wink} />
          <SvgImage {...greetingArt.joy} opacity={joy} />
        </G>
      </G>
    </Svg>}
    <Image testID="welcome-poof-original" source={require('../../assets/mascots/poof/poof-mascot.png')}
      resizeMode="contain" fadeDuration={0} onLoad={() => setArtReady(true)}
      style={[styles.original, { opacity: useLayers ? 0 : reveal }]} />
  </View>;
}

const styles = StyleSheet.create({
  stage: { width: 280, height: 260 },
  original: { position: 'absolute', left: 12, top: 25, width: 256, height: 256 * 1122 / 1402 },
});
