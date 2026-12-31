<script setup lang="ts">
import LuAvatar from '@vue-static-template/lulu/LuAvatar.vue'
import LuSpace from '@vue-static-template/lulu/LuSpace.vue'
</script>

<template>
  <LuSpace direction="vertical" size="md">
    <LuSpace size="md" align="center">
      <LuAvatar name="林清岚" size="xs" variant="primary" />
      <LuAvatar name="林清岚" size="sm" variant="primary" />
      <LuAvatar name="林清岚" size="md" variant="primary" status="online" />
      <LuAvatar name="Alice Chen" size="lg" variant="success" status="away" />
      <LuAvatar name="DevOps" size="xl" shape="square" variant="warning" status="busy" />
    </LuSpace>

    <LuSpace size="sm" align="center">
      <LuAvatar icon="user" variant="default" />
      <LuAvatar icon="zap" shape="square" variant="primary" />
      <LuAvatar icon="shield-check" variant="success" />
      <LuAvatar name="张工" variant="danger" status="offline" />
      <div class="demo-avatar-group" aria-label="协作成员头像组">
        <LuAvatar name="林清岚" size="sm" variant="primary" />
        <LuAvatar name="陈思远" size="sm" variant="success" />
        <LuAvatar name="Alex Wu" size="sm" variant="warning" />
        <LuAvatar size="sm" variant="default">+5</LuAvatar>
      </div>
    </LuSpace>
  </LuSpace>
</template>

<style scoped>
.demo-avatar-group {
  display: inline-flex;
  align-items: center;
  margin-left: 8px;
}

.demo-avatar-group > :not(:first-child) {
  margin-left: -8px;
}
</style>
