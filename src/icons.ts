import { createElement } from 'lucide';
import type { IconNode } from 'lucide';

export {
  Armchair,
  Box,
  CircleHelp,
  CircleLetterC,
  Download,
  Eye,
  EyeOff,
  FolderOpen,
  Info,
  Magnet,
  MoveDownLeft,
  MoveDownRight,
  MoveUpLeft,
  MoveUpRight,
  PersonStanding,
  RotateCcw,
  RotateCw,
  Ruler,
  Scan,
  SlidersHorizontal,
  TriangleAlert,
  Undo2,
} from 'lucide';

/** Lucide icon as an SVG element. */
export function icon(node: IconNode, size = 18): SVGElement {
  const el = createElement(node, { width: size, height: size, 'stroke-width': 1.75, 'aria-hidden': 'true' });
  el.classList.add('icon');
  return el;
}
