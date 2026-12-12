<!-- Modified by Sonar Hub contributors, 2026-12-12. See NOTICE. -->
<!-- Modified by lx-optimize, 2026-11-21; Sonar Hub contributors, 2026-12-12. See NOTICE. -->
<template>
  <material-search-input
    :model-value="searchText" bare :list="tipList" :visible-list="visibleList"
    @update:model-value="onInput" @event="handleEvent"
  />
</template>

<script>
import music from '@renderer/utils/musicSdk'
import { ref, watch, onBeforeUnmount } from '@common/utils/vueTools'
import { useRoute } from '@common/utils/vueRouter'
import { appSetting } from '@renderer/store/setting'
import { searchText as submittedText, searchPanelVisible } from '@renderer/store/search/state'
import { setSearchText, openSearch, closeSearch } from '@renderer/store/search/action'
import { getSearchSetting } from '@renderer/utils/data'
import { createSuggestions } from './searchSuggestions'

export default {
  setup() {
    const route = useRoute()
    const searchText = ref(submittedText.value)
    const visibleList = ref(false)
    const tipList = ref([])
    let isFocused = false

    // 仅使用已配置的联想源。联想失败不影响普通回车搜索。
    const suggestions = createSuggestions(async() => {
      const { temp_source } = await getSearchSetting()
      return music[temp_source]?.tipSearch
    }, list => {
      tipList.value = list
      visibleList.value = list.length > 0
    })
    onBeforeUnmount(suggestions.cancel)

    watch(searchPanelVisible, visible => {
      if (visible) return
      suggestions.cancel()
      if (route.name === 'SongListDetail') return
      if (appSetting['odc.isAutoClearSearchInput']) searchText.value = ''
      if (appSetting['odc.isAutoClearSearchList']) setSearchText('')
    })
    watch(submittedText, value => {
      if (value || searchPanelVisible.value) searchText.value = value
    })

    const onInput = text => {
      searchText.value = text
      if (isFocused) suggestions.request(text)
    }
    const submit = text => {
      suggestions.cancel()
      const query = text.trim()
      searchText.value = query
      if (query) openSearch(query)
      else {
        setSearchText('')
        closeSearch()
      }
    }

    const handleEvent = ({ action, data }) => {
      switch (action) {
        case 'focus':
          isFocused = true
          suggestions.request(searchText.value)
          break
        case 'suggest':
          suggestions.request(searchText.value)
          break
        case 'blur':
          isFocused = false
          suggestions.cancel()
          break
        case 'dismiss':
          suggestions.cancel()
          break
        case 'escape':
          suggestions.cancel()
          if (searchPanelVisible.value) closeSearch()
          else searchText.value = ''
          break
        case 'submit':
          submit(searchText.value)
          break
        case 'listClick':
          if (tipList.value[data]) submit(tipList.value[data])
      }
    }

    return { searchText, visibleList, tipList, handleEvent, onInput }
  },
}
</script>
