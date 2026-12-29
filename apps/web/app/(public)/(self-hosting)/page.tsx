import { MDXProvider } from '@mdx-js/react';
import type { ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router';
import { PageMetadata } from 'app/(public)/components/page-metadata';
import { PageContents } from 'app/components/page-contents';
import { Text } from 'app/components/text';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbSeparator,
} from 'app/components/ui/breadcrumb';
import { HostingButtons } from './components/hosting-buttons';
import SelfHostingMdx from './mdx/self-hosting.mdx';

const mdxComponents: ComponentProps<typeof MDXProvider>['components'] = {
  a: (props) => (
    <a
      {...props}
      className="font-medium text-link underline underline-offset-4"
    />
  ),
  h2: (props) => (
    <Text
      {...props}
      className="mt-4 scroll-mt-4 border-b border-border pb-2 !text-2xl"
      as="h2"
    />
  ),
};

const SelfHostingPage = () => {
  const { t } = useTranslation('public');
  const { pathname } = useLocation();

  const title = t('{{title}} | Pillage First!', {
    title: t('Host on Netlify'),
  });

  return (
    <PageContents>
      <PageMetadata
        title={title}
        description="Host your own copy of Pillage First! on Netlify from a GitHub fork, transfer your saved worlds and keep the game up to date."
        pathname={pathname}
      />
      <div className="flex flex-col gap-4 max-w-3xl px-2 lg:px-0 mx-auto">
        <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink to="/">{t('Home')}</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>{t('Host on Netlify')}</BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
        <main className="flex flex-col gap-4">
          <header className="flex flex-col gap-4 rounded-2xl bg-linear-to-br from-slate-950 via-teal-950 to-teal-800 p-5 text-white sm:p-8">
            <h1 className="text-3xl leading-tight font-semibold sm:text-4xl">
              Host Pillage First!{' '}
              <span className="text-[#32e6e2]">on Netlify</span>
            </h1>
            <p className="text-teal-50">
              Want to run your own version of the game? With GitHub and Netlify,
              you can customize the rules, choose when to update and share your
              version with friends.
            </p>
            <HostingButtons />
          </header>
          <MDXProvider components={mdxComponents}>
            <SelfHostingMdx />
          </MDXProvider>
        </main>
      </div>
    </PageContents>
  );
};

export default SelfHostingPage;
