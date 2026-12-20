/*
Cinny Project
Copyright 2021-present Ajay Bura
SPDX-License-Identifier: AGPL-3.0-only
https://cinny.in

Please see LICENSE file in root of repository for full details.
*/

import { useCallback } from 'react';
import { Editor } from 'slate';
import {
  customHtmlEqualsPlainText,
  getBeginCommand,
  getMentions,
  resetEditor,
  resetEditorHistory,
  toMatrixCustomHTML,
  toPlainText,
  trimCommand,
  trimCustomHtml,
} from '../../../components/editor';
import { useSetting } from '../../../state/hooks/settings';
import { MessageEvent } from '../../../../types/matrix/room';
import { Command, CommandRecord, SHRUG, TABLEFLIP, UNFLIP } from '../../../hooks/useCommands';
import { useClient } from '../../../hooks/useClient';
import { getMentionContent } from '../../../utils/room';
import { useRoom } from '../../../hooks/useRoom';
import { useMediaAuthentication } from '../../../hooks/useMediaAuthentication';
import { mxcToHttp } from '../../../../client/mxcToHttp';
import { getImageInfo } from '../../../utils/matrix';
import { getImageUrlBlob, loadImageElement } from '../../../utils/dom';
import { UploadItem } from '../../../state/room/roomInputDrafts';
import { Upload, UploadSuccess } from '../../../state/upload';
import { buildGalleryContent, getUploadMsgContent } from '../msgContent';
import {
  BaseContent,
  MsgType,
  MessageContent,
  RelationType,
  StickerContent,
} from '../../../../types/matrix/common';
import { useEnsureRoomEncryptionSession } from '../../../hooks/useEnsureRoomEncryptionSession';
import { LocalMessage } from '../../../../client/room/local-event';
import { useTimelineView } from './useTimeline';

const useSendLocalMessage = () => {
  const ct = useClient();
  const roomId = useRoom();
  const prepareEncryptionSession = useEnsureRoomEncryptionSession();
  const timeline = useTimelineView();

  const sendLocalMessage = useCallback(
    async (localMessage: LocalMessage) => {
      let wireMessage = localMessage.clone();

      if (ct.encryptedRooms.read.has(roomId)) {
        await prepareEncryptionSession();
        const encStr = await ct.machine.roomEncryption.encryptMessageEvent(
          roomId,
          localMessage.type,
          localMessage.content
        );
        const encContent = JSON.parse(encStr);

        wireMessage = new LocalMessage(roomId, MessageEvent.RoomMessageEncrypted, encContent);
      }

      const txnId = ct.getTxnId();

      await timeline.sendMessage(localMessage, wireMessage, txnId);
    },
    [ct, roomId, prepareEncryptionSession, timeline]
  );

  return sendLocalMessage;
};

export type ReplyToData = {
  userId: string;
  eventId: string;
  ping: boolean;
};

const serializeComposer = (editor: Editor, isMarkdown: boolean) => ({
  plainText: toPlainText(editor.children, isMarkdown).trim(),
  customHtml: trimCustomHtml(
    toMatrixCustomHTML(editor.children, {
      allowTextFormatting: true,
      allowBlockMarkdown: isMarkdown,
      allowInlineMarkdown: isMarkdown,
    })
  ),
});

const getComposerMentions = (
  ct: ReturnType<typeof useClient>,
  editor: Editor,
  replyTo?: ReplyToData
) => {
  const { users, room } = getMentions(ct, editor);
  if (replyTo && replyTo.userId !== ct.session.userId && replyTo.ping) {
    users.add(replyTo.userId);
  }
  return getMentionContent(Array.from(users), room);
};

const getMessageRelation = (threadId?: string, replyId?: string): BaseContent['m.relates_to'] => {
  if (threadId) {
    // Implicit replies point back to the root, while explicit replies keep their target.
    return {
      event_id: threadId,
      rel_type: RelationType.Thread,
      'm.in_reply_to': { event_id: replyId ?? threadId },
      ...(replyId ? {} : { is_falling_back: true }),
    };
  }
  return replyId ? { 'm.in_reply_to': { event_id: replyId } } : undefined;
};

export type SendMessageCallback = (replyTo?: ReplyToData) => void;

export const useSendMessage = (
  editor: Editor,
  commands: CommandRecord,
  threadId?: string
): SendMessageCallback => {
  const ct = useClient();
  const roomId = useRoom();
  const [isMarkdown] = useSetting('isMarkdown');

  const sendLocalMessage = useSendLocalMessage();

  const sendMessage: SendMessageCallback = useCallback(
    async (replyTo) => {
      const commandName = getBeginCommand(editor);
      let { plainText, customHtml } = serializeComposer(editor, isMarkdown);
      let msgType: MsgType = MsgType.Text;

      if (commandName) {
        plainText = trimCommand(commandName, plainText);
        customHtml = trimCommand(commandName, customHtml);
      }
      if (commandName === Command.Me) {
        msgType = MsgType.Emote;
      } else if (commandName === Command.Notice) {
        msgType = MsgType.Notice;
      } else if (commandName === Command.Shrug) {
        plainText = `${SHRUG} ${plainText}`;
        customHtml = `${SHRUG} ${customHtml}`;
      } else if (commandName === Command.TableFlip) {
        plainText = `${TABLEFLIP} ${plainText}`;
        customHtml = `${TABLEFLIP} ${customHtml}`;
      } else if (commandName === Command.UnFlip) {
        plainText = `${UNFLIP} ${plainText}`;
        customHtml = `${UNFLIP} ${customHtml}`;
      } else if (commandName) {
        const commandContent = commands[commandName as Command];
        if (commandContent) {
          commandContent.exe(plainText);
        }
        resetEditor(editor);
        resetEditorHistory(editor);
        return;
      }

      if (plainText === '') {
        return;
      }

      const body = plainText;
      const formattedBody = customHtml;
      const content: MessageContent = {
        msgtype: msgType,
        body,
        'm.mentions': getComposerMentions(ct, editor, replyTo),
      };

      if (replyTo || !customHtmlEqualsPlainText(formattedBody, body)) {
        content.format = 'org.matrix.custom.html';
        content.formatted_body = formattedBody;
      }
      const relation = getMessageRelation(threadId, replyTo?.eventId);
      if (relation) content['m.relates_to'] = relation;

      const localMessage = new LocalMessage(roomId, MessageEvent.RoomMessage, content);
      sendLocalMessage(localMessage);

      resetEditor(editor);
      resetEditorHistory(editor);
    },
    [ct, roomId, editor, isMarkdown, commands, threadId, sendLocalMessage]
  );

  return sendMessage;
};

export const useSendStickerMessage = (threadId?: string) => {
  const ct = useClient();
  const roomId = useRoom();
  const useAuthentication = useMediaAuthentication();

  const sendLocalMessage = useSendLocalMessage();

  const sendSticker = async (mxc: string, shortcode: string, label: string) => {
    const stickerUrl = mxcToHttp(ct.session.baseUrl, mxc, useAuthentication).url();
    if (!stickerUrl) return;

    const info = getImageInfo(
      await loadImageElement(stickerUrl),
      await getImageUrlBlob(stickerUrl)
    );
    const content: StickerContent = {
      body: label,
      url: mxc,
      info,
    };
    if (threadId) {
      content['m.relates_to'] = {
        event_id: threadId,
        rel_type: RelationType.Thread,
        'm.in_reply_to': { event_id: threadId },
        is_falling_back: true,
      };
    }

    const localMessage = new LocalMessage(roomId, MessageEvent.Sticker, content);
    sendLocalMessage(localMessage);
  };

  return sendSticker;
};

export const useSendUploadMessage = (
  editor: Editor,
  dropUploads: (uploads: Upload[]) => void,
  threadId?: string
) => {
  const ct = useClient();
  const roomId = useRoom();

  const sendLocalMessage = useSendLocalMessage();
  const [isMarkdown] = useSetting('isMarkdown');

  const sendUpload = async (
    uploadItems: UploadItem[],
    uploads: UploadSuccess[],
    replyTo?: ReplyToData
  ) => {
    const isGallery = uploads.length >= 2;
    const caption = isGallery ? serializeComposer(editor, isMarkdown) : undefined;
    const mentions = isGallery ? getComposerMentions(ct, editor, replyTo) : undefined;
    const relation = getMessageRelation(threadId, isGallery ? replyTo?.eventId : undefined);
    const contents = await Promise.all(
      uploads.map((upload, index) => {
        const item = uploadItems[index];
        if (item.file !== upload.file) throw new Error('Upload selection changed');
        return getUploadMsgContent(ct, item, upload.mxc);
      })
    );

    const payload = caption
      ? {
          ...buildGalleryContent(
            contents.map(({ msgtype, ...item }) => ({ ...item, itemtype: msgtype })),
            caption.plainText,
            caption.plainText && !customHtmlEqualsPlainText(caption.customHtml, caption.plainText)
              ? caption.customHtml
              : undefined
          ),
          'm.mentions': mentions,
        }
      : contents[0];
    if (!payload) return;

    const content = relation ? { ...payload, 'm.relates_to': relation } : payload;
    await sendLocalMessage(new LocalMessage(roomId, MessageEvent.RoomMessage, content));
    dropUploads(uploads);
  };

  return sendUpload;
};
