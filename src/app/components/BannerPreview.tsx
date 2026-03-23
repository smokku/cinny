/*
Cinny Project
Copyright 2021-present Ajay Bura
SPDX-License-Identifier: AGPL-3.0-only
https://cinny.in

Please see LICENSE file in root of repository for full details.
*/

import React from 'react';
import { Box, Text, color, config } from 'folds';

export function BannerPreview({ src, alt }: { src?: string; alt: string }) {
  return (
    <Box
      justifyContent="Center"
      alignItems="Center"
      style={{
        height: '100px',
        width: '100%',
        borderRadius: config.radii.R400,
        overflow: 'hidden',
        backgroundColor: color.SurfaceVariant.Container,
      }}
    >
      {src ? (
        <img
          src={src}
          key={src}
          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          alt={alt}
        />
      ) : (
        <Text priority="300" size="T200">
          No Banner Set
        </Text>
      )}
    </Box>
  );
}
