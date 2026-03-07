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

type ModernLayoutProps = {
  before?: ReactNode;
  context?: ReactNode;
};

export const ModernLayout = as<'div', ModernLayoutProps>(
  ({ before, context, children, ...props }, ref) => (
    <Box direction="Column" {...props} ref={ref}>
      {!!context && (
        <Box gap="300">
          <Box className={css.ModernBefore} shrink="No" />
          {context}
        </Box>
      )}
      <Box gap="300">
        <Box className={css.ModernBefore} shrink="No">
          {before}
        </Box>
        <Box grow="Yes" direction="Column">
          {children}
        </Box>
      </Box>
    </Box>
  )
);
