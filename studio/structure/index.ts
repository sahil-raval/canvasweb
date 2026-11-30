import {CogIcon} from '@sanity/icons/Cog'
import {DocumentIcon} from '@sanity/icons/Document'
import {DocumentTextIcon} from '@sanity/icons/DocumentText'
import {UserIcon} from '@sanity/icons/User'
import type {StructureResolver} from 'sanity/structure'

export const structure: StructureResolver = (S) =>
  S.list()
    .title('Canvas Content')
    .items([
      S.listItem()
        .title('Leads')
        .icon(UserIcon)
        .child(
          S.list().title('Leads').items(
            [
              ['New leads', 'status == "new" || !defined(status)'],
              ['Contacted', 'status == "contacted"'],
              ['Appraisal booked', 'status == "appraisal"'],
              ['Listed / signed', 'status == "won"'],
              ['Not proceeding', 'status == "lost"'],
              ['All leads', 'true'],
            ].map(([title, filter]) =>
              S.listItem()
                .title(title)
                .id(title.toLowerCase().replace(/[^a-z]+/g, '-'))
                .child(
                  S.documentList()
                    .title(title)
                    .schemaType('lead')
                    .filter(`_type == "lead" && (${filter})`)
                    .defaultOrdering([{field: 'receivedAt', direction: 'desc'}])
                    .initialValueTemplates([]),
                ),
            ),
          ),
        ),
      S.divider(),
      S.listItem()
        .title('Site Settings')
        .icon(CogIcon)
        .child(S.document().schemaType('siteSettings').documentId('siteSettings').title('Site Settings')),
      S.divider(),
      S.listItem()
        .title('Properties')
        .icon(DocumentIcon)
        .child(
          S.list().title('Properties').items([
            S.documentTypeListItem('listing').title('For Sale'),
            S.documentTypeListItem('rental').title('For Rent'),
          ]),
        ),
      S.documentTypeListItem('journalArticle').title('Journal').icon(DocumentTextIcon),
      S.documentTypeListItem('page').title('Pages').icon(DocumentIcon),
      S.documentTypeListItem('landingPage').title('Landing pages').icon(DocumentIcon),
      S.documentTypeListItem('suburb').title('Suburb pages').icon(DocumentIcon),
      S.documentTypeListItem('agent').title('Agents').icon(UserIcon),
      S.documentTypeListItem('review').title('Reviews').icon(UserIcon),
    ])
