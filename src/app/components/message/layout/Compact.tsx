/*
Cinny Project
Copyright 2021-present Ajay Bura
SPDX-License-Identifier: AGPL-3.0-only
https://cinny.in

Please see LICENSE file in root of repository for full details.
*/

import React, { ReactNode } from 'react';
import { Box, as } from 'folds';
import * as css from './layout.css';

type CompactLayoutProps = {
  before?: ReactNode;
  context?: ReactNode;
};

export const CompactLayout = as<'div', CompactLayoutProps>(
  ({ before, context, children, ...props }, ref) => (
    <Box direction="Column" {...props} ref={ref}>
      {!!context && (
        <Box gap="200">
          <Box className={css.CompactHeader} shrink="No" />
          {context}
        </Box>
      )}
      <Box gap="200">
        <Box className={css.CompactHeader} gap="200" shrink="No">
          {before}
        </Box>
        {children}
      </Box>
    </Box>
  )
);
