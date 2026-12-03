import React from 'react'

interface PageHeadingProps {
  icon: React.ReactNode
  title: string
  description?: React.ReactNode
}

export default function PageHeading({ icon, title, description }: PageHeadingProps) {
  return (
    <div className="workspace-page-heading">
      <span className="workspace-heading-icon" aria-hidden="true">{icon}</span>
      <div className="min-w-0">
        <h1 className="workspace-title">{title}</h1>
        {description && <p className="workspace-description">{description}</p>}
      </div>
    </div>
  )
}
