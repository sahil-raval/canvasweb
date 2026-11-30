import {defineConfig} from 'sanity'
import {structureTool} from 'sanity/structure'
import {visionTool} from '@sanity/vision'
import {schemaTypes} from './schemaTypes'
import {structure} from './structure'

const projectId = process.env.SANITY_STUDIO_PROJECT_ID || 'edbqqkej'
const dataset = process.env.SANITY_STUDIO_DATASET || 'production'
const singletonTypes = new Set(['siteSettings'])

export default defineConfig({
  name: 'canvas-real-estate',
  title: 'Canvas Real Estate CMS',
  projectId,
  dataset,
  // The /studio base path is set once, in sanity.cli.ts (setting it here too doubles it).
  plugins: [structureTool({structure}), visionTool({defaultApiVersion: '2026-01-01'})],
  schema: {
    types: schemaTypes,
    templates: (templates) => templates.filter(({schemaType}) => !singletonTypes.has(schemaType) && schemaType !== 'lead'),
  },
  document: {
    actions: (actions, context) =>
      singletonTypes.has(context.schemaType)
        ? actions.filter(({action}) => action !== 'duplicate' && action !== 'delete')
        : context.schemaType === 'lead'
          ? actions.filter(({action}) => action !== 'duplicate')
          : actions,
    newDocumentOptions: (prev) => prev.filter((item) => item.templateId !== 'lead'),
  },
})
