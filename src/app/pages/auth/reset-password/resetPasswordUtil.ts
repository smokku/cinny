/*
Cinny Project
Copyright 2021-present Ajay Bura
SPDX-License-Identifier: AGPL-3.0-only
https://cinny.in

Please see LICENSE file in root of repository for full details.
*/

import { MatrixError, MatrixRequest, parseMatrixResp } from 'neurone/lib/matrix-request';
import {
  postPassword,
  PostPasswordBody,
  PostPasswordOK,
} from 'neurone/lib/api/matrix/client/v3/account';
import { AuthResponse } from '../../../utils/matrix-uia';
import { getJSONRequest } from '../../../../client/request';

export type ResetPasswordResponse = Record<string, never>;
export type ResetPasswordResult =
  | [AuthResponse, undefined, undefined]
  | [undefined, MatrixError, undefined]
  | [undefined, undefined, ResetPasswordResponse];
export const submitPasswordChange = async (
  requestJSON: MatrixRequest,
  requestData: PostPasswordBody
): Promise<ResetPasswordResult> => {
  const response = await requestJSON(postPassword({ body: requestData }));
  const [passwordError, passwordResult] = await parseMatrixResp<PostPasswordOK>(response);

  if (passwordError) {
    if (
      passwordError.status === 401 &&
      'flows' in passwordError.data &&
      Array.isArray(passwordError.data.flows)
    ) {
      const authData = passwordError.data as AuthResponse;
      return [authData, undefined, undefined];
    }
    return [undefined, passwordError, undefined];
  }
  return [undefined, undefined, passwordResult];
};

export const resetPassword = (
  baseUrl: string,
  requestData: PostPasswordBody
): Promise<ResetPasswordResult> => submitPasswordChange(getJSONRequest(baseUrl), requestData);
