// How many API requests are in flight. The top loading bar in App.vue watches this.
import { reactive } from 'vue'

export const busy = reactive({ n: 0 })
