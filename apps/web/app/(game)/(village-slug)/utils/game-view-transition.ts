// Keep the tile styles loaded after the map route unmounts so the clone stays visible.
import mapStyles from 'app/(game)/(village-slug)/(map)/components/cell.module.scss';

export const gameViews = new Set([
  'map-page',
  'resources-page',
  'village-page',
]);

// Safari stalls compositing the old scrollable map. Keep just the visible
// grid behind the incoming fields until React's view transition finishes.
export const preserveMapGrid = (view: HTMLDivElement) => {
  return () => {
    const transition = document.activeViewTransition;
    const grid = view.querySelector<HTMLElement>('[data-map-grid]');
    if (!transition || !grid) {
      return;
    }

    const { top, left, width, height } = grid.getBoundingClientRect();
    const layer = document.createElement('div');
    layer.className = mapStyles.exit;
    layer.inert = true;
    layer.dataset.mapExit = '';
    Object.assign(layer.style, {
      top: `${top}px`,
      left: `${left}px`,
      width: `${width}px`,
      height: `${height}px`,
    });

    const tiles = grid.cloneNode(true) as HTMLElement;
    layer.append(tiles);
    document.body.append(layer);
    tiles.scrollTo(grid.scrollLeft, grid.scrollTop);

    const remove = () => layer.remove();
    transition.finished.then(remove, remove);
  };
};
