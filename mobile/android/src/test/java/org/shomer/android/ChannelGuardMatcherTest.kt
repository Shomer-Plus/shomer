package org.shomer.android

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ChannelGuardMatcherTest {

    @Test
    fun blocksExactAndBadgeAnnotatedUpdatesAndChannelsInHebrewAndEnglish() {
        assertTrue(ChannelGuardMatcher.isBlockedTabLabel("Updates"))
        assertTrue(ChannelGuardMatcher.isBlockedTabLabel("Updates, 3 new"))
        assertTrue(ChannelGuardMatcher.isBlockedTabLabel("Channels (2)"))
        assertTrue(ChannelGuardMatcher.isBlockedTabLabel("ערוצים"))
        assertTrue(ChannelGuardMatcher.isBlockedTabLabel("עדכונים"))
        assertTrue(ChannelGuardMatcher.isBlockedTabLabel("עדכונים, 5 חדשים"))
    }

    @Test
    fun detectsDeepLinkedChannelDirectoryHeaders() {
        assertTrue(ChannelGuardMatcher.isChannelDirectoryHeader("Find channels"))
        assertTrue(ChannelGuardMatcher.isChannelDirectoryHeader("Explore channels"))
        assertTrue(ChannelGuardMatcher.isChannelDirectoryHeader("חיפוש ערוצים"))
        assertTrue(ChannelGuardMatcher.isChannelDirectoryHeader("גילוי ערוצים"))
    }

    @Test
    fun neverBlocksNormalWhatsAppChatsOrCalls() {
        assertFalse(ChannelGuardMatcher.isBlockedTabLabel("Chats"))
        assertFalse(ChannelGuardMatcher.isBlockedTabLabel("Chats, 12 unread"))
        assertFalse(ChannelGuardMatcher.isBlockedTabLabel("Calls"))
        assertFalse(ChannelGuardMatcher.isBlockedTabLabel("צ'אטים"))
        assertFalse(ChannelGuardMatcher.isBlockedTabLabel("שיחות"))
        assertFalse(ChannelGuardMatcher.isBlockedTabLabel("הגדרות"))
        assertFalse(ChannelGuardMatcher.isChannelDirectoryHeader("Chats"))
    }
}
