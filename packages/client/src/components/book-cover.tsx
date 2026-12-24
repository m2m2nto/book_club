import { cn } from '../lib/utils';

export type BookSummary = {
  title: string;
  author: string;
  coverUrl: string | null;
};

// Drawn for books without a cover: a background, a text colour and two more
// colours, used for two shapes on a 100 by 150 page. The shapes leave the top
// free for the title.
const palettes = [
  ['#cfe8f4', '#12304a', '#ffffff', '#3f7da0'],
  ['#0b6470', '#ffffff', '#9fe0dc', '#053c45'],
  ['#f59a23', '#2b1200', '#2b1200', '#ffffff'],
  ['#f9cfe0', '#5a1436', '#b83270', '#5a1436'],
  ['#cf2a1f', '#ffffff', '#ffd84d', '#ffffff'],
  ['#e9e2ff', '#3b1c80', '#7a4fd6', '#3b1c80'],
  ['#bfe8cf', '#0d3a26', '#4fa86b', '#1f6b45'],
  ['#2a1f5c', '#ffffff', '#ffd84d', '#ff8a65'],
] as const;

const shapes = [
  // Mountains under a moon
  ['M66 68a17 17 0 1 0 .1 0Z', 'M0 118 26 88 46 108 72 80 100 112V150H0Z'],
  // Arches in water
  [
    'M12 150V96a17 17 0 0 1 34 0V150ZM54 150V96a17 17 0 0 1 34 0V150Z',
    'M0 132Q12 124 25 132T50 132 75 132 100 132V150H0Z',
  ],
  // Two halves
  ['M47 78a32 32 0 0 0 0 64Z', 'M53 78a32 32 0 0 1 0 64Z'],
  // Towers
  [
    'M10 150V96h16V150ZM40 150V84l10-14 10 14V150ZM76 150V90h14V150Z',
    'M24 150V112a10 10 0 0 1 20 0V150ZM58 150V108h20V150Z',
  ],
  // Marbles
  [
    'M24 84a10 10 0 1 0 .1 0ZM62 76a10 10 0 1 0 .1 0ZM44 104a10 10 0 1 0 .1 0Z',
    'M80 98a10 10 0 1 0 .1 0ZM20 122a10 10 0 1 0 .1 0ZM66 124a10 10 0 1 0 .1 0Z',
  ],
  // Tree
  ['M50 72a30 24 0 1 0 .1 0Z', 'M46 112h8V150h-8Z'],
  // Hills
  ['M0 104Q28 76 58 104T100 98V150H0Z', 'M0 130Q40 104 100 128V150H0Z'],
  // Sunset
  ['M50 74a32 32 0 1 0 .1 0Z', 'M0 126Q25 108 50 126T100 126V150H0Z'],
] as const;

// The same title always gets the same drawing.
const drawingFor = (title: string) => {
  let sum = 0;
  for (const letter of title) sum = (sum * 31 + letter.charCodeAt(0)) % 9973;
  return {
    palette: palettes[sum % palettes.length]!,
    shape: shapes[Math.floor(sum / palettes.length) % shapes.length]!,
  };
};

// Decorative: always show the title in text beside or below it.
export const BookCover = ({
  book,
  className,
}: {
  book: BookSummary;
  className?: string;
}) => {
  if (book.coverUrl) {
    return (
      <span
        className={cn('cover bg-[color:var(--color-canvas-subtle)]', className)}
      >
        <img alt="" loading="lazy" src={book.coverUrl} />
      </span>
    );
  }

  const { palette, shape } = drawingFor(book.title);
  const [background, color, firstColor, secondColor] = palette;
  return (
    <span
      aria-hidden
      className={cn('cover', className)}
      data-title={book.title}
      style={{ background, color }}
    >
      <svg preserveAspectRatio="none" viewBox="0 0 100 150">
        <path d={shape[0]} fill={firstColor} />
        <path d={shape[1]} fill={secondColor} />
      </svg>
    </span>
  );
};
