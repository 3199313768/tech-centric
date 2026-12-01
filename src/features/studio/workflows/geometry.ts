/**
 * 工作流画布几何常量。
 *
 * 节点尺寸必须与 `components.css` 中 `.sg-workflow-node` 的 `11.25rem × 8rem`
 * （16px 根字号下 180 × 128）保持一致；抽到这里是为了让画布连线和缩略图共用同一份数值，
 * 避免两边分别调整后连线端点与小地图错位。
 */
export const WORKFLOW_NODE_WIDTH = 180
export const WORKFLOW_NODE_HEIGHT = 128

/** 画布 surface 的固定世界尺寸，用于渲染 SVG 背景与连线。 */
export const WORKFLOW_CANVAS_WIDTH = 2200
export const WORKFLOW_CANVAS_HEIGHT = 1400
