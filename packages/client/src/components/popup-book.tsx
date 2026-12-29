import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';

import { t } from '../lib/i18n';
import { cn } from '../lib/utils';
import { drawScenes } from './popup-scenes';

const clamp = (value: number, min = 0, max = 1) =>
  Math.min(max, Math.max(min, value));
const mix = (from: number, to: number, part: number) =>
  from + (to - from) * part;
const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - (2 - 2 * x) ** 3 / 2);

// The last page rests for a moment before the book scrolls away.
const REST = 1.03;

// A pop-up book that opens by itself and turns its pages as the visitor
// scrolls. Its leaves share one fold: a leaf lies flat (90 degrees), then
// stands up (0) and becomes the wall of its scene, with the next leaf as the
// floor. The paper pieces stay parallel to the wall, so they rise and fold with
// it, as in a real one.
export const PopupBook = ({ captions }: { captions: ReactNode[] }) => {
  const [scenes] = useState(drawScenes);
  const [page, setPage] = useState(0);
  const film = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const world = useRef<HTMLDivElement>(null);
  const last = scenes.length - 1;

  const goTo = (next: number) => {
    const top = film.current!.offsetTop;
    const length = film.current!.offsetHeight - stage.current!.offsetHeight;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({
      top:
        next > last
          ? top + film.current!.offsetHeight
          : top + (length * next) / last / REST,
      behavior: still ? 'auto' : 'smooth',
    });
  };

  useEffect(() => {
    const filmElement = film.current!;
    const stageElement = stage.current!;
    const worldElement = world.current!;
    const leaves = [
      ...worldElement.querySelectorAll<HTMLElement>('.popup-leaf'),
    ];
    const pieces = [
      ...worldElement.querySelectorAll<HTMLElement>('.popup-piece'),
    ];
    const placed = scenes.flatMap((scene, sceneIndex) =>
      scene.pieces.map((piece) => ({ piece, sceneIndex })),
    );
    const still =
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? true;

    let height = 0;
    let unit = 0;
    let isNarrow = false;
    const resize = () => {
      const stageWidth = stageElement.clientWidth;
      const stageHeight = stageElement.clientHeight;
      isNarrow = stageWidth < 760;
      const width = isNarrow
        ? Math.min(stageWidth * 0.84, stageHeight * 0.52)
        : Math.min(stageWidth * 0.47, stageHeight * 0.98);
      height = width * (isNarrow ? 0.86 : 0.68);
      unit = (width / 900) * (isNarrow ? 1.24 : 1.14);
      worldElement.style.setProperty('--popup-width', `${width}px`);
      worldElement.style.setProperty('--popup-height', `${height}px`);
      pieces.forEach((element, index) => {
        const { piece } = placed[index]!;
        element.style.width = `${piece.width * unit}px`;
        element.style.height = `${piece.height * unit}px`;
        element.style.left = `${(piece.x - 0.5) * width - (piece.width * unit) / 2}px`;
        element.style.top = `${-piece.height * unit}px`;
      });
    };

    const pointer = { x: 0, y: 0 };
    const tilt = { x: 0, y: 0 };
    const onPointerMove = (event: PointerEvent) => {
      pointer.x = event.clientX / window.innerWidth - 0.5;
      pointer.y = event.clientY / window.innerHeight - 0.5;
    };

    let position = 0;
    let request = 0;
    const start = performance.now();
    const draw = (now: number) => {
      request = requestAnimationFrame(draw);
      const box = filmElement.getBoundingClientRect();
      if (box.bottom < 0) return;

      const seconds = Math.max(0, now - start) / 1000;
      const length = Math.max(1, box.height - stageElement.clientHeight);
      const scrolled = clamp((-box.top / length) * REST) * last;
      // Each page holds still for part of the way, then turns.
      const turn = clamp((scrolled % 1) / 0.52 - 0.46);
      position = still
        ? Math.round(scrolled)
        : mix(position, Math.floor(scrolled) + turn, 0.14);
      const opened = still ? 1 : ease(clamp((seconds - 0.4) / 1.9));
      const progress = position + opened;
      setPage(clamp(Math.round(progress) - 1, 0, last));

      tilt.x = mix(tilt.x, pointer.x, 0.06);
      tilt.y = mix(tilt.y, pointer.y, 0.06);
      const lean = still ? 0 : -5 * Math.sin(progress * Math.PI);
      worldElement.style.transform = `rotateX(${mix(-66, isNarrow ? -27 : -22, opened) - tilt.y * 9}deg) rotateY(${tilt.x * 13 + lean * opened - (1 - opened) * 14}deg)`;

      const angles = leaves.map((_, i) => 90 * (1 - ease(clamp(progress - i))));
      leaves.forEach((leaf, i) => {
        const isShown = i >= progress - 1.02 && i <= progress + 1.4;
        leaf.style.visibility = isShown ? 'visible' : 'hidden';
        leaf.style.transform = `translateY(${i * 0.6}px) rotateX(${-angles[i]!}deg)`;
      });
      pieces.forEach((element, index) => {
        const { piece, sceneIndex } = placed[index]!;
        const wall = angles[sceneIndex]!;
        const floor = (angles[sceneIndex + 1]! * Math.PI) / 180;
        const isShown = wall < 88 && floor > 0.035;
        element.style.visibility = isShown ? 'visible' : 'hidden';
        if (!isShown) return;

        const depth = piece.depth * height;
        const y = sceneIndex * 0.6 - 1 - depth * Math.cos(floor);
        const z = 1 + index * 0.05 + depth * Math.sin(floor);
        const lift = (piece.lift ?? 0) * unit * (1 - wall / 90);
        const swing =
          piece.sway && !still ? 2.5 * Math.sin(seconds * 1.3 + index) : 0;
        const pivot = piece.sway === 'from the top' ? piece.height * unit : 0;
        element.style.transform = `translate3d(0, ${y}px, ${z}px) rotateX(${-wall}deg) translateY(${-lift - pivot}px) rotate(${swing}deg) translateY(${pivot}px)`;
      });
    };

    resize();
    request = requestAnimationFrame(draw);
    window.addEventListener('resize', resize);
    stageElement.addEventListener('pointermove', onPointerMove);
    return () => {
      cancelAnimationFrame(request);
      window.removeEventListener('resize', resize);
      stageElement.removeEventListener('pointermove', onPointerMove);
    };
  }, [last, scenes]);

  return (
    <div className="popup-film" ref={film}>
      <div
        className="popup-stage"
        ref={stage}
        style={{ background: scenes[page]!.background }}
      >
        <div aria-hidden className="popup-view">
          <div className="popup-world" ref={world}>
            {[...scenes, null].map((scene, i) => (
              <div className="popup-leaf" key={i}>
                <div className="popup-face">{scene?.wall}</div>
                <div
                  className="popup-face popup-face--back"
                  style={{ background: scenes[i - 1]?.floor }}
                >
                  {i ? null : (
                    <span className="popup-title">
                      Book
                      <br />
                      Club
                    </span>
                  )}
                </div>
              </div>
            ))}
            {scenes.map((scene, i) =>
              scene.pieces.map((piece, j) => (
                <div className="popup-piece" key={`${i}-${j}`}>
                  {piece.art}
                </div>
              )),
            )}
          </div>
        </div>
        {captions.map((caption, i) => (
          <div
            className={cn('popup-caption', {
              'popup-caption--on': i === page,
              'popup-caption--light': i === 1,
            })}
            key={i}
          >
            {caption}
          </div>
        ))}
        <div className={cn('popup-turn', { 'text-white': page === 1 })}>
          <button
            aria-label={t('Previous page')}
            disabled={!page}
            onClick={() => goTo(page - 1)}
            type="button"
          >
            <ArrowLeft aria-hidden />
          </button>
          {scenes.map((_, i) => (
            <i className={cn({ on: i === page })} key={i} />
          ))}
          <button
            aria-label={t('Next page')}
            onClick={() => goTo(page + 1)}
            type="button"
          >
            <ArrowRight aria-hidden />
          </button>
        </div>
      </div>
    </div>
  );
};
