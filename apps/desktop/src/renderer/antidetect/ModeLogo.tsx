/** Mandy's logo in each mode (DESIGN.md §2): the masked one is the antidetect mode's. */
import normal from '../assets/mandy-logo.png';
import masked from './mandy-antidetect.png';

export const modeLogo = (antidetect: boolean): string => (antidetect ? masked : normal);

export function ModeLogo({ antidetect, className }: { antidetect: boolean; className: string | undefined }) {
  return <img className={className} src={modeLogo(antidetect)} alt="" draggable={false} />;
}
