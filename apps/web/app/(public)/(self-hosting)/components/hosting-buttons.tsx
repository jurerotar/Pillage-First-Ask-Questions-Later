import { FaGithub } from 'react-icons/fa6';
import { SiNetlify } from 'react-icons/si';
import { buttonVariants } from 'app/components/ui/cvas/button-cva';

const repository =
  'https://github.com/jurerotar/Pillage-First-Ask-Questions-Later';

export const ForkButton = () => (
  <a
    className={buttonVariants({
      variant: null,
      size: 'lg',
      className:
        'w-fit border border-white/30 bg-[#24292e] text-white shadow-xs hover:bg-[#363c42]',
    })}
    href={`${repository}/fork`}
    target="_blank"
    rel="noopener noreferrer"
  >
    <FaGithub aria-hidden />
    Fork on GitHub
  </a>
);

export const HostingButtons = () => (
  <div className="flex flex-wrap gap-3">
    <a
      className={buttonVariants({
        variant: null,
        size: 'lg',
        className: 'bg-[#32e6e2] text-[#014847] shadow-xs hover:bg-[#14d8d4]',
      })}
      href={`https://app.netlify.com/start/deploy?repository=${repository}`}
      target="_blank"
      rel="noopener noreferrer"
    >
      <SiNetlify aria-hidden />
      Deploy to Netlify
    </a>
    <ForkButton />
  </div>
);
