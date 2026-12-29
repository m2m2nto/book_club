import type { ReactNode } from 'react';

import { t } from '../lib/i18n';
import { BookCover } from './book-cover';

// The paper scenes of the book on the welcome page. All sizes are in 900ths of
// the page's width. Titles and dates are examples.

export type PaperPiece = {
  x: number; // Centre, from 0 (left) to 1 (right)
  lift?: number; // Height above the floor
  width: number;
  height: number;
  depth: number; // Distance from the fold, from 0 to 1
  sway?: 'gently' | 'from the top';
  art: ReactNode;
};

export type Scene = {
  background: string;
  floor: string;
  wall: ReactNode;
  pieces: PaperPiece[];
};

const plum = 'var(--color-accent-primary)';
const pink = 'var(--color-field-pink)';
const sun = 'var(--color-field-sun)';
const sky = 'var(--color-field-sky)';
const white = '#ffffff';
const red = '#cf2a1f';
const teal = '#0b6470';
const orange = '#f59a23';
const violet = '#7a4fd6';
const lilac = '#e9e2ff';
const night = '#2a1f5c';
const wine = '#5a1436';
const mint = '#bfe8cf';

const range = (count: number) => Array.from({ length: count }, (_, i) => i);

const Drawing = ({
  width,
  height,
  children,
}: {
  width: number;
  height: number;
  children: ReactNode;
}) => <svg viewBox={`0 0 ${width} ${height}`}>{children}</svg>;

const Wall = ({ children }: { children: ReactNode }) => (
  <svg preserveAspectRatio="xMidYMax slice" viewBox="0 0 900 560">
    {children}
  </svg>
);

const Words = ({
  x,
  y,
  size,
  fill = plum,
  children,
}: {
  x: number;
  y: number;
  size: number;
  fill?: string;
  children: ReactNode;
}) => (
  <text
    fill={fill}
    fontSize={size}
    fontWeight="800"
    textAnchor="middle"
    x={x}
    y={y}
  >
    {children}
  </text>
);

// People, 100 wide and 130 high, cut off where a table would be.
const hair = {
  bob: 'M20 72C8 6 92 6 80 72 74 72 74 40 66 32 50 40 34 36 30 40 26 50 26 72 20 72Z',
  short: 'M22 46C16 10 84 10 78 46 70 30 30 30 22 46Z',
  curls: 'M24 40C20 14 40 8 50 14 64 4 86 20 76 42 66 28 40 32 24 40Z',
  bun: 'M50 2a13 13 0 1 0 .1 0ZM22 46C16 12 84 12 78 46 66 34 34 34 22 46Z',
};

const people = [
  ['#f3c9a5', '#5a2d16', teal, hair.bob],
  ['#8d5a3b', '#1d1016', sun, hair.short],
  ['#f7d9bf', red, violet, hair.bun],
  ['#c98d62', '#2b1200', white, hair.curls],
  ['#f3c9a5', '#d9d2dc', red, hair.short],
  ['#6f4329', '#1d1016', sky, hair.bob],
  ['#f7d9bf', orange, '#1f6b45', hair.curls],
] as const;

const Person = ({ index }: { index: number }) => {
  const [skin, hairColor, top, hairShape] = people[index % people.length]!;
  return (
    <>
      <path d="M4 130C4 92 24 84 50 84s46 8 46 46Z" fill={top} />
      <path d="M41 66h18v22a9 9 0 0 1-18 0Z" fill={skin} />
      <circle cx="50" cy="48" fill={skin} r="26" />
      <path d={hairShape} fill={hairColor} />
      <circle cx="41" cy="50" fill={plum} r="2.6" />
      <circle cx="59" cy="50" fill={plum} r="2.6" />
      <path
        d="M42 59q8 8 16 0"
        fill="none"
        stroke={plum}
        strokeLinecap="round"
        strokeWidth="2.6"
      />
    </>
  );
};

export const Crowd = () => (
  <svg aria-hidden viewBox="0 0 1160 210">
    {range(15).map((i) => (
      <g
        key={i}
        transform={`translate(${i * 76 - 15} ${i % 2 ? 78 : 46}) scale(1.28)`}
      >
        <Person index={i * 3} />
      </g>
    ))}
  </svg>
);

const person = (
  index: number,
  x: number,
  width: number,
  depth: number,
  lift = 0,
): PaperPiece => ({
  x,
  lift,
  width,
  height: width * 1.3,
  depth,
  art: (
    <Drawing height={130} width={100}>
      <Person index={index} />
    </Drawing>
  ),
});

const book = (
  title: string,
  x: number,
  width: number,
  depth: number,
): PaperPiece => ({
  x,
  width,
  height: width * 1.5,
  depth,
  art: <BookCover book={{ title, author: '', coverUrl: null }} />,
});

const bubble = (
  lines: string[],
  fill: string,
  tail: 'left' | 'right',
  place: Pick<PaperPiece, 'x' | 'lift' | 'depth'>,
): PaperPiece => ({
  ...place,
  width: 300,
  height: 215,
  sway: 'gently',
  art: (
    <Drawing height={230} width={320}>
      <path d="M155 118h10v112h-10Z" fill={white} opacity=".45" />
      <rect fill={fill} height="118" rx="36" width="320" />
      <path
        d={tail === 'right' ? 'M250 110l34 40-4-44Z' : 'M70 110l-34 40 4-44Z'}
        fill={fill}
      />
      {lines.map((line, i) => (
        <Words
          key={line}
          size={34}
          x={160}
          y={(lines.length > 1 ? 50 : 71) + i * 38}
        >
          {line}
        </Words>
      ))}
    </Drawing>
  ),
});

// A book as a house under snow, with its points on a flag.
const house = (
  title: string,
  x: number,
  width: number,
  depth: number,
  points?: number,
): PaperPiece => ({
  x,
  width,
  height: width * 1.5,
  depth,
  art: (
    <div className="popup-house">
      <BookCover book={{ title, author: '', coverUrl: null }} />
      <Drawing height={150} width={100}>
        <path d="M-7 38 50 2l57 36Z" fill={plum} />
        <path
          d="M-7 38 50 2l57 36-11 1q-7 8-14 0-8 9-16 0-9 10-18 0-9 9-17 0-7 8-15 0-8 8-15 0Z"
          fill={white}
        />
        {points ? (
          <>
            <path d="M50 4V-46" stroke={plum} strokeWidth="3" />
            <path d="M50-46h44l-10 15 10 15H50Z" fill={red} />
            <Words fill={white} size={24} x={67} y={-22}>
              {points}
            </Words>
          </>
        ) : null}
      </Drawing>
    </div>
  ),
});

const calendarSheet = (
  date: string,
  answers: number,
  place: Pick<PaperPiece, 'x' | 'lift' | 'width' | 'depth'>,
  isChosen = false,
): PaperPiece => {
  const [weekday, day] = date.split(' ');
  return {
    ...place,
    height: place.width * 1.2,
    art: (
      <Drawing height={180} width={150}>
        <rect
          fill={isChosen ? plum : white}
          height="168"
          rx="14"
          width="150"
          y="12"
        />
        <path
          d="M0 56V26a14 14 0 0 1 14-14h122a14 14 0 0 1 14 14v30Z"
          fill={isChosen ? sun : pink}
        />
        <path
          d="M40 0v26M110 0v26"
          stroke={isChosen ? pink : plum}
          strokeLinecap="round"
          strokeWidth="9"
        />
        <Words size={25} x={75} y={45}>
          {weekday}
        </Words>
        <Words fill={isChosen ? white : plum} size={64} x={75} y={122}>
          {day}
        </Words>
        {range(answers).map((i) => (
          <circle
            cx={75 + (i - (answers - 1) / 2) * 14}
            cy="153"
            fill={isChosen ? sun : 'var(--color-border-strong)'}
            key={i}
            r="5"
          />
        ))}
      </Drawing>
    ),
  };
};

const emptyLeaf = (x: number, lift: number): PaperPiece => ({
  x,
  lift,
  width: 76,
  height: 114,
  depth: 0.3,
  sway: 'gently',
  art: (
    <Drawing height={150} width={100}>
      <rect
        fill="var(--color-surface-tint)"
        height="144"
        rx="8"
        stroke={plum}
        strokeDasharray="11 8"
        strokeWidth="5"
        width="94"
        x="3"
        y="3"
      />
      <path
        d="M50 58v34M33 75h34"
        stroke={plum}
        strokeLinecap="round"
        strokeWidth="7"
      />
    </Drawing>
  ),
});

const cover = (): Scene => ({
  background: pink,
  floor: sun,
  wall: (
    <Wall>
      <rect fill={sky} height="560" width="900" />
      {range(18).map((i) => {
        const at = (angle: number) =>
          `${450 + 900 * Math.cos(angle)} ${470 + 900 * Math.sin(angle)}`;
        return (
          <path
            d={`M450 470L${at(i * 0.349)} ${at(i * 0.349 + 0.17)}Z`}
            fill="#a9def4"
            key={i}
          />
        );
      })}
      <circle cx="450" cy="400" fill={white} r="215" />
    </Wall>
  ),
  pieces: [
    book('Ulysses', 0.13, 125, 0.2),
    book('Dracula', 0.28, 150, 0.14),
    book('Nana', 0.44, 165, 0.2),
    book('Persuasion', 0.61, 180, 0.12),
    book('Germinal', 0.77, 150, 0.2),
    book('Emma', 0.9, 125, 0.14),
    {
      x: 0.5,
      width: 620,
      height: 165,
      depth: 0.52,
      art: (
        <Drawing height={165} width={620}>
          <rect fill={plum} height="157" rx="34" width="620" y="8" />
          <Words fill={white} size={112} x={310} y={117}>
            Book Club
          </Words>
        </Drawing>
      ),
    },
    person(0, 0.13, 112, 0.7),
    person(4, 0.88, 112, 0.7),
  ],
});

const lostInTheChat = (): Scene => ({
  background: plum,
  floor: 'var(--color-border-strong)',
  wall: (
    <Wall>
      <rect fill="var(--color-accent-primary-hover)" height="560" width="900" />
      {range(12).map((i) => (
        <path
          d={`M0 ${i * 50 + 10}H900M${i * 82} 0V560`}
          key={i}
          stroke="#75508a"
          strokeWidth="3"
        />
      ))}
      {range(26).map((i) => (
        <rect
          fill="var(--color-border-strong)"
          height="14"
          key={i}
          rx="7"
          width={30 + ((i * 13) % 34)}
          x={((i * 7) % 11) * 82 + 10}
          y={((i * 5) % 10) * 50 + 24}
        />
      ))}
    </Wall>
  ),
  pieces: [
    bubble([t('What are we'), t('reading now?')], white, 'left', {
      x: 0.2,
      lift: 120,
      depth: 0.1,
    }),
    bubble([t('Which date'), t('was it?')], sun, 'right', {
      x: 0.56,
      lift: 190,
      depth: 0.06,
    }),
    bubble([t('And where?')], pink, 'right', {
      x: 0.84,
      lift: 95,
      depth: 0.14,
    }),
    bubble([t('Who is coming?')], sky, 'left', {
      x: 0.36,
      lift: 20,
      depth: 0.38,
    }),
    bubble([t('Did we already'), t('read that one?')], white, 'right', {
      x: 0.73,
      depth: 0.5,
    }),
    person(3, 0.13, 140, 0.66),
    person(1, 0.5, 120, 0.74),
  ],
});

const december = (): Scene => ({
  background: sun,
  floor: white,
  wall: (
    <Wall>
      <rect fill={night} height="560" width="900" />
      <circle cx="690" cy="120" fill={sun} r="58" />
      {range(60).map((i) => (
        <circle
          cx={(i * 137) % 900}
          cy={(i * 83) % 470}
          fill={white}
          key={i}
          r={2 + (i % 4)}
        />
      ))}
      <path d="M0 400Q220 290 450 390T900 350V560H0Z" fill="#54409a" />
    </Wall>
  ),
  pieces: [
    house('Mrs Dalloway', 0.1, 120, 0.12, 2),
    house('Dracula', 0.3, 140, 0.08, 4),
    house('Persuasion', 0.5, 165, 0.12, 5),
    house('Walden', 0.71, 140, 0.08, 3),
    house('Moby-Dick', 0.9, 120, 0.12, 1),
    house('Dubliners', 0.2, 105, 0.42),
    house('Germinal', 0.4, 110, 0.36),
    house('Candide', 0.62, 110, 0.4),
    house('Carmilla', 0.81, 100, 0.36),
    person(6, 0.08, 110, 0.76),
    person(5, 0.93, 110, 0.76),
  ],
});

const findADay = (): Scene => ({
  background: sky,
  floor: pink,
  wall: (
    <Wall>
      <rect fill={white} height="560" width="900" />
      <Words size={74} x={450} y={92}>
        {t('January')}
      </Words>
      {range(35).map((i) => (
        <rect
          fill={[8, 17, 26].includes(i) ? sun : 'var(--color-canvas-subtle)'}
          height="70"
          key={i}
          rx="12"
          width="96"
          x={66 + (i % 7) * 112}
          y={120 + Math.floor(i / 7) * 86}
        />
      ))}
    </Wall>
  ),
  pieces: [
    calendarSheet(t('Tue 12'), 4, {
      x: 0.13,
      lift: 30,
      width: 150,
      depth: 0.16,
    }),
    calendarSheet(t('Thu 14'), 6, {
      x: 0.37,
      lift: 60,
      width: 150,
      depth: 0.12,
    }),
    calendarSheet(t('Tue 19'), 5, {
      x: 0.66,
      lift: 60,
      width: 150,
      depth: 0.12,
    }),
    calendarSheet(t('Wed 20'), 3, {
      x: 0.89,
      lift: 30,
      width: 150,
      depth: 0.16,
    }),
    calendarSheet(t('Wed 13'), 9, { x: 0.5, width: 245, depth: 0.45 }, true),
    person(2, 0.2, 130, 0.6),
    person(5, 0.33, 115, 0.76),
    person(0, 0.7, 115, 0.76),
    person(1, 0.84, 130, 0.6),
  ],
});

const spines = [sun, pink, white, sky, orange, lilac, red];

const theEvening = (): Scene => ({
  background: pink,
  floor: orange,
  wall: (
    <Wall>
      <rect fill={teal} height="560" width="900" />
      <rect fill={night} height="230" rx="95" width="190" x="90" y="110" />
      <circle cx="215" cy="185" fill={sun} r="26" />
      <path d="M185 110V340M90 235H280" stroke={white} strokeWidth="10" />
      <path
        d="M600 170h230M600 290h230"
        stroke={plum}
        strokeLinecap="round"
        strokeWidth="12"
      />
      {spines.map((fill, i) => (
        <g key={fill}>
          <rect
            fill={fill}
            height={76 - ((i * 7) % 24)}
            width="24"
            x={612 + i * 29}
            y={88 + ((i * 7) % 24)}
          />
          <rect
            fill={spines[(i + 3) % spines.length]}
            height={78 - ((i * 11) % 26)}
            width="24"
            x={612 + i * 29}
            y={206 + ((i * 11) % 26)}
          />
        </g>
      ))}
    </Wall>
  ),
  pieces: [
    {
      x: 0.5,
      lift: 215,
      width: 290,
      height: 319,
      depth: 0.3,
      sway: 'from the top',
      art: (
        <Drawing height={330} width={300}>
          <path d="M150-30v150" stroke={plum} strokeWidth="6" />
          <path d="M70 190 0 330h300L230 190Z" fill={sun} opacity=".5" />
          <path d="M150 100c60 0 92 46 96 94H54c4-48 36-94 96-94Z" fill={red} />
          <ellipse cx="150" cy="194" fill={white} rx="34" ry="13" />
        </Drawing>
      ),
    },
    person(0, 0.27, 150, 0.2, 58),
    person(1, 0.42, 150, 0.16, 66),
    person(2, 0.58, 150, 0.16, 66),
    person(3, 0.73, 150, 0.2, 58),
    {
      x: 0.5,
      width: 680,
      height: 146,
      depth: 0.42,
      art: (
        <Drawing height={150} width={700}>
          <path d="M80 30h26v120H80ZM594 30h26v120h-26Z" fill={wine} />
          <rect fill={plum} height="46" rx="23" width="700" />
        </Drawing>
      ),
    },
    {
      x: 0.5,
      lift: 143,
      width: 470,
      height: 59,
      depth: 0.45,
      art: (
        <Drawing height={70} width={560}>
          <rect fill={red} height="16" rx="4" width="120" x="10" y="50" />
          <rect fill={sun} height="16" rx="4" width="104" x="22" y="34" />
          <rect fill={lilac} height="16" rx="4" width="110" x="14" y="18" />
          <path
            d="M210 20h50v32a14 14 0 0 1-14 14h-22a14 14 0 0 1-14-14Z"
            fill={white}
          />
          <path
            d="M260 28h10a9 9 0 0 1 0 22h-10"
            fill="none"
            stroke={white}
            strokeWidth="7"
          />
          <path
            d="M340 66V44M326 66h28M322 8h36q2 36-18 36T322 8Z"
            fill={sky}
            stroke={sky}
            strokeWidth="5"
          />
          <path
            d="M420 62q35-18 60 0 25-18 60 0V20q-35-14-60 2-25-16-60-2Z"
            fill={white}
          />
          <path d="M480 22v40" stroke={plum} strokeWidth="3" />
        </Drawing>
      ),
    },
    person(4, 0.12, 170, 0.6),
    person(6, 0.88, 170, 0.6),
  ],
});

const leaves: Array<[title: string, x: number, lift: number]> = [
  ['Persuasion', 0.2, 150],
  ['Dracula', 0.32, 232],
  ['Walden', 0.45, 300],
  ['Mrs Dalloway', 0.6, 300],
  ['Moby-Dick', 0.72, 225],
  ['Nana', 0.82, 160],
  ['Dubliners', 0.4, 175],
  ['Ulysses', 0.63, 165],
];

const growing = (): Scene => ({
  background: sun,
  floor: mint,
  wall: (
    <Wall>
      <rect fill={sky} height="560" width="900" />
      <circle cx="220" cy="110" fill={white} r="62" />
      <path d="M0 420Q200 320 460 410T900 380V560H0Z" fill="#4fa86b" />
    </Wall>
  ),
  pieces: [
    {
      x: 0.5,
      lift: 22,
      width: 640,
      height: 430,
      depth: 0.2,
      art: (
        <Drawing height={470} width={700}>
          <path
            d="M325 470Q345 330 318 230L170 150l8-14 140 62-24-108 16-4 34 122 72-128 16 9-64 150 158-66 6 14-160 92Q360 360 392 470Z"
            fill={plum}
          />
        </Drawing>
      ),
    },
    ...leaves.map(([title, x, lift]) => ({
      ...book(title, x, 76, 0.26),
      lift,
      sway: 'gently' as const,
    })),
    emptyLeaf(0.09, 215),
    emptyLeaf(0.24, 305),
    emptyLeaf(0.52, 205),
    emptyLeaf(0.78, 312),
    emptyLeaf(0.93, 240),
    {
      x: 0.5,
      width: 540,
      height: 87,
      depth: 0.4,
      art: (
        <Drawing height={90} width={560}>
          <path
            d="M280 84Q150 30 0 62V22Q150-8 280 42 410-8 560 22v40Q410 30 280 84Z"
            fill={white}
          />
          <path d="M280 42v44" stroke={plum} strokeWidth="5" />
          <path
            d="M0 62Q150 30 280 84 410 30 560 62v14Q410 48 280 92 150 48 0 76Z"
            fill={plum}
          />
        </Drawing>
      ),
    },
    person(3, 0.16, 125, 0.6),
    person(1, 0.29, 110, 0.74),
    person(2, 0.75, 110, 0.74),
    person(5, 0.88, 125, 0.6),
  ],
});

// One per page of the book, in the member's language.
export const drawScenes = (): Scene[] => [
  cover(),
  lostInTheChat(),
  december(),
  findADay(),
  theEvening(),
  growing(),
];
