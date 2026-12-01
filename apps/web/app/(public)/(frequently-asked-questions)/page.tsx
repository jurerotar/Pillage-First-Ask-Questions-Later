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
import FrequentlyAskedQuestionsMdx from './mdx/frequently-asked-questions.mdx';

const mdxComponents: ComponentProps<typeof MDXProvider>['components'] = {
  h2: (props) => (
    <Text
      {...props}
      className="mt-4 scroll-mt-4 border-b border-border pb-2 !text-2xl"
      as="h2"
    />
  ),
  h3: (props) => (
    <Text
      {...props}
      className="mb-2 scroll-mt-4"
      as="h3"
    />
  ),
};

const FrequentlyAskedQuestionsPage = () => {
  const { t } = useTranslation('public');
  const { pathname } = useLocation();

  const title = t('{{title}} | Pillage First!', {
    title: 'Frequently asked questions',
  });

  return (
    <PageContents>
      <PageMetadata
        title={title}
        description="Learn how to get started with Pillage First!, choose game world settings, play offline, back up your saves, and follow the project's development."
        pathname={pathname}
      />
      <div className="flex flex-col gap-4 max-w-3xl px-2 lg:px-0 mx-auto">
        <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink to="/">{t('Home')}</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>{t('Frequently asked questions')}</BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
        <main className="flex flex-col gap-4">
          <MDXProvider components={mdxComponents}>
            <FrequentlyAskedQuestionsMdx />
          </MDXProvider>
        </main>
      </div>
    </PageContents>
  );
};

export default FrequentlyAskedQuestionsPage;
